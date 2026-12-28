import {
  BadRequestException,
  Body,
  ForbiddenException,
  Req,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
  Controller,
  Get,
  Header,
  Headers,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  ServiceUnavailableException,
  StreamableFile,
  UseGuards,
} from "@nestjs/common";
import { Throttle, ThrottlerGuard } from "@nestjs/throttler";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { Readable } from "node:stream";
import { Pool, PoolClient } from "pg";
import isUUID from "validator/lib/isUUID";
import { AuthStore, token, digest, matches, hash, origin } from "../auth/core";
import { OriginGuard } from "../auth/controller";
import { MarkingService } from "../steganography/marking.service";
import { bucket, storageClient } from "../storage/r2";

const missing = () => new NotFoundException("unavailable");
function uuid(id: unknown) {
  if (typeof id !== "string" || !isUUID(id)) throw new BadRequestException();
  return id;
}
@Controller("sharing")
@UseGuards(OriginGuard)
export class SharingController {
  constructor(
    private auth: AuthStore,
    private marking: MarkingService,
  ) {}
  private pool = process.env.MARKING_DATABASE_URL
    ? new Pool({ connectionString: process.env.MARKING_DATABASE_URL, max: 8 })
    : null;
  private storage = storageClient();
  async onModuleDestroy() {
    await this.pool?.end();
    this.storage?.destroy();
  }
  private async transaction<T>(fn: (db: PoolClient) => Promise<T>) {
    if (!this.pool) throw new ServiceUnavailableException();
    const db = await this.pool.connect();
    try {
      await db.query("BEGIN");
      const result = await fn(db);
      await db.query("COMMIT");
      return result;
    } catch (e) {
      await db.query("ROLLBACK");
      if ((e as { code?: string }).code === "23514") throw missing();
      throw e;
    } finally {
      db.release();
    }
  }
  private async scope(db: PoolClient, owner: string) {
    await db.query("SELECT set_config('app.designer_id',$1,true)", [owner]);
  }
  @Post("create")
  @Header("Cache-Control", "private, no-store")
  async create(
    @Headers("cookie") cookie: string,
    @Body() body: Record<string, string>,
  ) {
    await this.auth.current(cookie);
    const method = body?.method;
    if (method !== "PNG" && method !== "LINK") throw new BadRequestException();
    const designId = uuid(body.designId),
      traderId = uuid(body.traderId);
    const confirmedShareId =
      body.confirmedShareId === undefined
        ? undefined
        : uuid(body.confirmedShareId);
    const secret = method === "LINK" ? token() : null;
    if (
      secret &&
      (typeof body.password !== "string" ||
        body.password.trim().length < 8 ||
        body.password.length > 128)
    )
      throw new BadRequestException("password");
    const link = secret
      ? { tokenHash: digest(secret), passwordHash: await hash(body.password) }
      : undefined;
    const { shareId, expiresAt } = await this.marking.createCopy(cookie, {
      designId,
      traderId,
      method,
      confirmedShareId,
      link,
    });
    return {
      shareId,
      expiresAt,
      url: secret ? origin + "/share/" + secret : undefined,
    };
  }
  @Get("history")
  @Header("Cache-Control", "private, no-store")
  async history(@Headers("cookie") cookie: string, @Query("page") page = "0") {
    const user = await this.auth.current(cookie);
    if (typeof page !== "string" || !/^\d{1,7}$/.test(page))
      throw new BadRequestException();
    return this.transaction(async (db) => {
      await this.scope(db, user.id);
      const { rows } = await db.query(
        `SELECT s.id,s."designCode",s."shopName",s."traderNumber",s."createdAt",s.method,l.downloads,l."expiresAt",
 CASE WHEN l.id IS NULL THEN NULL WHEN l."revokedAt" IS NOT NULL THEN 'revoked' WHEN l."expiresAt"<=now() THEN 'expired' WHEN l.downloads>=3 THEN 'used' ELSE 'active' END AS state
 FROM shares s LEFT JOIN share_links l ON l."designerId"=s."designerId" AND l."shareId"=s.id
 WHERE s."designerId"=$1 ORDER BY s."createdAt" DESC,s.id DESC LIMIT 21 OFFSET $2`,
        [user.id, Number(page) * 20],
      );
      return { items: rows.slice(0, 20), more: rows.length > 20 };
    });
  }
  private async file(key: string) {
    if (!this.storage) throw new ServiceUnavailableException();
    const object = await this.storage.send(
      new GetObjectCommand({ Bucket: bucket, Key: key }),
      { abortSignal: AbortSignal.timeout(120000) },
    );
    if (!(object.Body instanceof Readable))
      throw new ServiceUnavailableException();
    return object.Body;
  }
  private attachment(body: Readable, id: string) {
    return new StreamableFile(body, {
      type: "image/png",
      disposition: 'attachment; filename="TrapButi-' + id + '.png"',
    });
  }
  @Get("download/:id")
  @Header("Cache-Control", "private, no-store")
  async download(
    @Headers("cookie") cookie: string,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    const user = await this.auth.current(cookie);
    const row = await this.transaction(async (db) => {
      await this.scope(db, user.id);
      const { rows } = await db.query(
        `SELECT i."objectKey" FROM shared_images i JOIN shares s ON s.id=i."shareId" AND i."designerId"=s."designerId"
 WHERE s."designerId"=$1 AND s.id=$2 AND s.method='PNG'`,
        [user.id, id],
      );
      return rows[0];
    });
    if (!row) throw missing();
    return this.attachment(await this.file(row.objectKey), id);
  }
  @Post("redeem")
  @Header("Cache-Control", "private, no-store")
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  async redeem(@Body() body: Record<string, string>) {
    if (
      typeof body?.token !== "string" ||
      !/^(?:[a-f0-9]{64})$/.test(body.token) ||
      typeof body.password !== "string" ||
      body.password.length > 128
    )
      throw missing();
    const tokenHash = digest(body.token);
    const link = await this.transaction(async (db) => {
      await db.query("SELECT set_config('app.link_digest',$1,true)", [
        tokenHash,
      ]);
      const {
        rows: [link],
      } = await db.query(
        `SELECT id,"designerId","shareId","passwordHash" FROM share_links
 WHERE "tokenHash"=$1 AND downloads<3 AND "revokedAt" IS NULL AND "expiresAt">now()`,
        [tokenHash],
      );
      if (!link) throw missing();
      await this.scope(db, link.designerId);
      const {
        rows: [image],
      } = await db.query(
        `SELECT "objectKey" FROM shared_images WHERE "designerId"=$1 AND "shareId"=$2`,
        [link.designerId, link.shareId],
      );
      if (!image) throw missing();
      return { ...link, ...image };
    });
    if (!(await matches(body.password, link.passwordHash))) throw missing();
    const stream = await this.file(link.objectKey);
    try {
      await this.transaction(async (db) => {
        await this.scope(db, link.designerId);
        // The database trigger atomically checks expiry and the three-download cap.
        const result = await db.query(
          `INSERT INTO download_logs ("designerId","linkId")
 SELECT id,$2 FROM designers WHERE id=$1 AND status='ACTIVE'`,
          [link.designerId, link.id],
        );
        if (!result.rowCount) throw missing();
      });
    } catch (e) {
      stream.destroy();
      throw e;
    }
    return this.attachment(stream, link.shareId);
  }
}

@Controller("sharing")
export class TraceController {
  private tracing = false;
  constructor(
    private auth: AuthStore,
    private marking: MarkingService,
  ) {}
  @Post("trace")
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @Header("Cache-Control", "private, no-store")
  async trace(
    @Headers("cookie") cookie: string,
    @Req() req: import("node:http").IncomingMessage,
  ) {
    if (req.headers.origin !== origin) throw new ForbiddenException();
    await this.auth.current(cookie);
    if (req.headers["content-type"] !== "image/png")
      throw new UnsupportedMediaTypeException();
    const limit = 256 * 1024 * 1024;
    if (Number(req.headers["content-length"]) > limit)
      throw new PayloadTooLargeException();
    // A large upload can temporarily require two buffers plus decoded pixels.
    if (this.tracing) throw new ServiceUnavailableException("Trace busy");
    this.tracing = true;
    try {
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > limit) throw new PayloadTooLargeException();
        chunks.push(chunk);
      }
      const png = Buffer.concat(chunks, size);
      if (!png.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")))
        throw new BadRequestException();
      chunks.length = 0;
      return { match: await this.marking.matchCopy(cookie, png) };
    } finally {
      this.tracing = false;
    }
  }
}
