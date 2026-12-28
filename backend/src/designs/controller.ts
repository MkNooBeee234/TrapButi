import {
  Controller,
  Post,
  Get,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Body,
  Req,
  Param,
  Injectable,
  ExecutionContext,
  ForbiddenException,
  BadRequestException,
  NotFoundException,
  ConflictException,
  ServiceUnavailableException,
  ParseUUIDPipe,
  Header,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { randomUUID } from "node:crypto";
import { Pool, PoolClient } from "pg";
import sharp from "sharp";
import {
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { AuthStore, origin, value } from "../auth/core";
import { bucket, storageClient } from "../storage/r2";

@Injectable()
class DesignerGuard {
  constructor(private auth: AuthStore) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    if (req.method !== "GET" && req.headers.origin !== origin)
      throw new ForbiddenException();
    req.owner = (await this.auth.current(req.headers.cookie)).id;
    return true;
  }
}
type Owner = { owner: string };
const quota = () => new ConflictException("quota");
const format = () => new BadRequestException("format");
async function prepare(bytes: Buffer) {
  try {
    const image = sharp(bytes, { limitInputPixels: 60000000, failOn: "error" });
    const info = await image.metadata();
    if (!["jpeg", "webp", "png"].includes(info.format) || (info.pages ?? 1) > 1)
      throw format();
    const thumbnail = await image
      .rotate()
      .resize(640, 480, { fit: "cover" })
      .webp({ quality: 82 })
      .toBuffer();
    return { thumbnail, mime: "image/" + info.format };
  } catch {
    throw format();
  }
}
@Controller("designs")
@UseGuards(DesignerGuard)
export class DesignsController {
  private readonly pool = process.env.DESIGN_DATABASE_URL
    ? new Pool({ connectionString: process.env.DESIGN_DATABASE_URL, max: 8 })
    : null;
  private readonly storage = storageClient();
  private timer?: NodeJS.Timeout;
  onModuleInit() {
    if (this.pool && this.storage)
      this.timer = setInterval(
        () =>
          void this.cleanup().catch(() =>
            console.error("Image cleanup deferred"),
          ),
        60000,
      );
  }
  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.pool?.end();
    this.storage?.destroy();
  }
  private db() {
    if (!this.pool) throw new ServiceUnavailableException("setup");
    return this.pool;
  }
  private r2() {
    if (!this.storage) throw new ServiceUnavailableException("setup");
    return this.storage;
  }
  private async transaction<T>(
    owner: string,
    work: (db: PoolClient) => Promise<T>,
  ) {
    const db = await this.db().connect();
    try {
      await db.query("BEGIN");
      await db.query("SELECT set_config('app.designer_id',$1,true)", [owner]);
      const active = await db.query(
        "SELECT id FROM designers WHERE id=$1 AND status='ACTIVE' FOR UPDATE",
        [owner],
      );
      if (!active.rowCount) throw new ForbiddenException();
      const data = await work(db);
      await db.query("COMMIT");
      return data;
    } catch (error) {
      await db.query("ROLLBACK");
      const code = (error as { code?: string }).code;
      if (code === "23505") throw new ConflictException("duplicate");
      if (code === "23514") throw quota();
      throw error;
    } finally {
      db.release();
    }
  }
  // Claims are time limited. Repeating a delete after an interrupted worker is safe.
  private async cleanup(id?: string) {
    const result = await this.db().query(
      `UPDATE image_cleanup SET due=now()+interval '2 minutes'
 WHERE id IN (SELECT id FROM image_cleanup WHERE due<=now() AND ($1::uuid IS NULL OR id=$1)
 ORDER BY due LIMIT 10 FOR UPDATE SKIP LOCKED) RETURNING *`,
      [id || null],
    );
    for (const row of result.rows) {
      for (const key of new Set([row.original, row.thumbnail])) {
        await this.r2().send(
          new DeleteObjectCommand({ Bucket: bucket, Key: key }),
          { abortSignal: AbortSignal.timeout(15000) },
        );
      }
      await this.db().query("DELETE FROM image_cleanup WHERE id=$1", [row.id]);
    }
    return !!result.rowCount;
  }
  @Post("upload")
  @UseInterceptors(
    FileInterceptor("photo", {
      limits: { fileSize: 25 * 1024 * 1024, files: 1, fields: 0, parts: 2 },
    }),
  )
  async upload(
    @Req() { owner }: Owner,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file?.buffer?.length) throw format();
    const r2 = this.r2();
    await this.transaction(owner, async (db) => {
      const available = await db.query(
        'SELECT 1 FROM storage_usage WHERE "designerId"=$1 AND "limitBytes"-"originalBytes"-"sharedBytes">=$2',
        [owner, file.size],
      );
      if (!available.rowCount) throw quota();
    });
    const { thumbnail, mime } = await prepare(file.buffer);
    const uuid = randomUUID(),
      base = owner + "/designs/" + uuid,
      original = base + "/original",
      thumb = base + "/thumb.webp";
    // Record both keys before writing. Only the successful metadata transaction cancels cleanup.
    await this.db().query(
      "INSERT INTO image_cleanup (id,original,thumbnail,due) VALUES ($1,$2,$3,now()+interval '1 hour')",
      [uuid, original, thumb],
    );
    try {
      for (const [Key, Body, ContentType] of [
        [original, file.buffer, mime],
        [thumb, thumbnail, "image/webp"],
      ] as const) {
        await r2.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key,
            Body,
            ContentType,
            CacheControl: "private, no-store",
          }),
          { abortSignal: AbortSignal.timeout(60000) },
        );
      }
      return await this.transaction(owner, async (db) => {
        const job = await db.query(
          "DELETE FROM image_cleanup WHERE id=$1 AND due>now()",
          [uuid],
        );
        if (!job.rowCount) throw new ServiceUnavailableException();
        let code: string;
        do {
          const {
            rows: [row],
          } = await db.query(
            'UPDATE designers SET "nextDesignNumber"="nextDesignNumber"+1,"updatedAt"=now() WHERE id=$1 RETURNING "nextDesignNumber"-1 AS n',
            [owner],
          );
          code = "D" + String(row.n).padStart(3, "0");
        } while (
          (
            await db.query(
              'SELECT id FROM designs WHERE "designerId"=$1 AND code=$2',
              [owner, code],
            )
          ).rowCount
        );
        await db.query(
          'INSERT INTO designs (id,"designerId",code) VALUES ($1,$2,$3)',
          [uuid, owner, code],
        );
        await db.query(
          'INSERT INTO design_images ("designerId","designId","objectKey","thumbnailKey",bytes,"mimeType") VALUES ($1,$2,$3,$4,$5,$6)',
          [owner, uuid, original, thumb, file.size, mime],
        );
        return { uuid, code };
      });
    } catch (error) {
      await this.db().query("UPDATE image_cleanup SET due=now() WHERE id=$1", [
        uuid,
      ]);
      await this.cleanup(uuid).catch(() => false);
      throw error;
    }
  }
  @Post("rename")
  async rename(
    @Req() { owner }: Owner,
    @Body("uuid", ParseUUIDPipe) uuid: string,
    @Body("code") input: string,
  ) {
    const code = value(input, 40).toUpperCase();
    if (!/^[\p{L}\p{N}][\p{L}\p{N}\p{M} _.-]{0,39}$/u.test(code))
      throw new BadRequestException("code");
    return this.transaction(owner, async (db) => {
      const result = await db.query(
        'UPDATE designs SET code=$3,"updatedAt"=now() WHERE id=$1 AND "designerId"=$2 AND "deletedAt" IS NULL',
        [uuid, owner, code],
      );
      if (!result.rowCount) throw new NotFoundException();
      return { uuid, code };
    });
  }
  @Get("original/:uuid")
  @Header("Cache-Control", "private, no-store")
  async original(
    @Req() { owner }: Owner,
    @Param("uuid", ParseUUIDPipe) uuid: string,
  ) {
    const key = await this.transaction(owner, async (db) => {
      const {
        rows: [row],
      } = await db.query(
        'SELECT "objectKey" FROM design_images WHERE "designId"=$1 AND "designerId"=$2',
        [uuid, owner],
      );
      if (!row) throw new NotFoundException();
      return row.objectKey;
    });
    return {
      url: await getSignedUrl(
        this.r2(),
        new GetObjectCommand({ Bucket: bucket, Key: key }),
        { expiresIn: 60 },
      ),
    };
  }
  @Post("delete")
  async remove(
    @Req() { owner }: Owner,
    @Body("uuid", ParseUUIDPipe) uuid: string,
  ) {
    this.r2();
    await this.transaction(owner, async (db) => {
      const {
        rows: [image],
      } = await db.query(
        'DELETE FROM design_images WHERE "designId"=$1 AND "designerId"=$2 RETURNING "objectKey","thumbnailKey"',
        [uuid, owner],
      );
      if (!image) throw new NotFoundException();
      await db.query(
        'UPDATE designs SET "deletedAt"=now(),"updatedAt"=now() WHERE id=$1 AND "designerId"=$2',
        [uuid, owner],
      );
      await db.query(
        "INSERT INTO image_cleanup (id,original,thumbnail) VALUES ($1,$2,$3)",
        [uuid, image.objectKey, image.thumbnailKey],
      );
    });
    return {
      deleted: true,
      cleanupPending: !(await this.cleanup(uuid).catch(() => false)),
    };
  }
}
