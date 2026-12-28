import {
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { Pool, PoolClient } from "pg";
import { randomUUID } from "node:crypto";
import { AuthStore } from "../auth/core";
import { bucket, storageClient } from "../storage/r2";
import { extractCandidate, markCopy } from "./lsb";

type Request = {
  designId: string;
  traderId: string;
  method: "PNG" | "LINK";
  link?: { tokenHash: string; passwordHash: string };
  confirmedShareId?: string;
};
@Injectable()
export class MarkingService {
  constructor(private auth: AuthStore) {}
  private readonly pool = process.env.MARKING_DATABASE_URL
    ? new Pool({ connectionString: process.env.MARKING_DATABASE_URL, max: 4 })
    : null;
  private readonly storage = storageClient();
  async onModuleDestroy() {
    await this.pool?.end();
    this.storage?.destroy();
  }
  private db() {
    if (!this.pool) throw new ServiceUnavailableException("setup");
    return this.pool;
  }
  private async scoped<T>(owner: string, work: (db: PoolClient) => Promise<T>) {
    const db = await this.db().connect();
    try {
      await db.query("BEGIN");
      await db.query("SELECT set_config('app.designer_id',$1,true)", [owner]);
      const result = await work(db);
      await db.query("COMMIT");
      return result;
    } catch (e) {
      await db.query("ROLLBACK");
      if ((e as { code?: string }).code === "23514")
        throw new ConflictException("quota");
      throw e;
    } finally {
      db.release();
    }
  }
  private async source(
    db: PoolClient,
    owner: string,
    request: Request,
    required: number,
  ) {
    // Serialize quota and repeat-share checks per workspace.
    const {
      rows: [quota],
    } = await db.query(
      `SELECT "limitBytes"-"sharedBytes"-"originalBytes" AS remaining FROM storage_usage WHERE "designerId"=$1 FOR UPDATE`,
      [owner],
    );
    if (!quota || BigInt(quota.remaining) < BigInt(required))
      throw new ConflictException("quota");
    const args = [owner, request.designId, request.traderId];
    const {
      rows: [item],
    } = await db.query(
      `SELECT d.code, i."objectKey",i.bytes,t.number,t."shopName"
 FROM designers u JOIN designs d ON d."designerId"=u.id
 JOIN design_images i ON i."designerId"=u.id AND i."designId"=d.id
 JOIN traders t ON t."designerId"=u.id
 WHERE u.id=$1 AND u.status='ACTIVE' AND d.id=$2 AND t.id=$3
 AND d."deletedAt" IS NULL AND t."archivedAt" IS NULL`,
      args,
    );
    if (!item) throw new NotFoundException();
    const {
      rows: [previous],
    } = await db.query(
      `SELECT id,"createdAt" FROM shares WHERE "designerId"=$1 AND "designId"=$2 AND "traderId"=$3 ORDER BY "createdAt" DESC,id DESC LIMIT 1`,
      args,
    );
    if (previous && previous.id !== request.confirmedShareId)
      throw new ConflictException({ message: "confirmReshare", previous });
    return item;
  }
  // Internal operation only. The caller handles delivery, never the image codec.
  async createCopy(cookie: string, request: Request) {
    const { id: owner } = await this.auth.current(cookie);
    if ((request.method === "LINK") !== !!request.link)
      throw new ConflictException("linkDetails");
    if (!this.storage) throw new ServiceUnavailableException("setup");
    const source = await this.scoped(owner, (db) =>
      this.source(db, owner, request, 1),
    );
    const response = await this.storage.send(
      new GetObjectCommand({ Bucket: bucket, Key: source.objectKey }),
      { abortSignal: AbortSignal.timeout(60000) },
    );
    const expected = Number(source.bytes);
    if (!response.Body || expected > 25 * 1024 * 1024 || expected <= 0)
      throw new ConflictException("sourceChanged");
    // Some object stores use chunked transfers without Content-Length.
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of response.Body as AsyncIterable<Buffer>) {
      size += chunk.length;
      if (size > expected) throw new ConflictException("sourceChanged");
      chunks.push(chunk);
    }
    if (size !== expected) throw new ConflictException("sourceChanged");
    const original = Buffer.concat(chunks, size);
    const { trackingId, png } = await markCopy(original);
    if ((await extractCandidate(png)) !== trackingId)
      throw new ConflictException("markVerificationFailed");
    const shareId = randomUUID();
    const key = owner + "/shares/" + shareId + ".png";
    // A crash before commit leaves a durable cleanup job, never a dangling share.
    await this.scoped(owner, async (db) => {
      await this.source(db, owner, request, png.length);
      await db.query(
        "INSERT INTO image_cleanup (id,original,thumbnail,due) VALUES ($1,$2,$2,now()+interval '1 hour')",
        [shareId, key],
      );
    });
    try {
      await this.storage.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: png,
          ContentType: "image/png",
          CacheControl: "private, no-store",
        }),
        { abortSignal: AbortSignal.timeout(60000) },
      );
      return await this.scoped(owner, async (db) => {
        const current = await this.source(db, owner, request, png.length);
        if (
          current.objectKey !== source.objectKey ||
          current.code !== source.code ||
          current.number !== source.number ||
          current.shopName !== source.shopName
        )
          throw new ConflictException("sourceChanged");
        const job = await db.query(
          "DELETE FROM image_cleanup WHERE id=$1 AND due>now()",
          [shareId],
        );
        if (!job.rowCount) throw new ServiceUnavailableException("expiredJob");
        await db.query(
          `INSERT INTO shares(id,"designerId","designId","traderId",method,"designCode","traderNumber","shopName","createdAt") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,clock_timestamp())`,
          [
            shareId,
            owner,
            request.designId,
            request.traderId,
            request.method,
            current.code,
            current.number,
            current.shopName,
          ],
        );
        await db.query(
          'INSERT INTO tracking_records ("designerId","shareId","trackingId") VALUES ($1,$2,$3)',
          [owner, shareId, trackingId],
        );
        await db.query(
          'INSERT INTO shared_images ("designerId","shareId","objectKey",bytes) VALUES ($1,$2,$3,$4)',
          [owner, shareId, key, png.length],
        );
        let expiresAt: Date | undefined;
        if (request.link) {
          const {
            rows: [link],
          } = await db.query(
            'INSERT INTO share_links ("designerId","shareId","tokenHash","passwordHash") VALUES ($1,$2,$3,$4) RETURNING "expiresAt"',
            [owner, shareId, request.link.tokenHash, request.link.passwordHash],
          );
          expiresAt = link.expiresAt;
        }
        return { shareId, trackingId, bytes: png.length, expiresAt };
      });
    } catch (e) {
      await this.db().query("UPDATE image_cleanup SET due=now() WHERE id=$1", [
        shareId,
      ]);
      throw e;
    }
  }
  async matchCopy(cookie: string, png: Buffer) {
    const { id: owner } = await this.auth.current(cookie);
    const candidate = await extractCandidate(png);
    if (!candidate) return null;
    return this.scoped(owner, async (db) => {
      const {
        rows: [match],
      } = await db.query(
        `SELECT t."trackingId",s.id AS "shareId",s."designCode",s."traderNumber",s."shopName",s.method,s."createdAt"
 FROM tracking_records t JOIN shares s ON s."designerId"=t."designerId" AND s.id=t."shareId"
 WHERE t."designerId"=$1 AND t."trackingId"=$2`,
        [owner, candidate],
      );
      return match ?? null;
    });
  }
}
