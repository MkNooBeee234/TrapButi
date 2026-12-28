import {
  Controller,
  Post,
  Body,
  BadRequestException,
  ConflictException,
  UseGuards,
  Get,
  Header,
  Headers,
  Query,
  ServiceUnavailableException,
} from "@nestjs/common";
import { OriginGuard } from "../auth/controller";
import { Pool } from "pg";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { AuthStore } from "../auth/core";

import { storageClient, bucket as R2_BUCKET } from "../storage/r2";
const { DASHBOARD_DATABASE_URL } = process.env;
@Controller("dashboard")
export class DashboardController {
  constructor(private readonly auth: AuthStore) {}
  private readonly pool = DASHBOARD_DATABASE_URL
    ? new Pool({ connectionString: DASHBOARD_DATABASE_URL, max: 8 })
    : null;
  private readonly storage = storageClient();
  async onModuleDestroy() {
    this.storage?.destroy();
    await this.pool?.end();
  }
  @Post("storage")
  @UseGuards(OriginGuard)
  @Header("Cache-Control", "private, no-store")
  async requestStorage(
    @Headers("cookie") cookie: string,
    @Body() body: { mb?: number },
  ) {
    const { id } = await this.auth.current(cookie);
    const mb = body?.mb;
    if (
      typeof mb !== "number" ||
      !Number.isSafeInteger(mb) ||
      mb <= 0 ||
      !Number.isSafeInteger(mb * 1000000)
    )
      throw new BadRequestException();
    if (!this.pool) throw new ServiceUnavailableException();
    const db = await this.pool.connect();
    try {
      await db.query("BEGIN");
      await db.query("SELECT set_config('app.designer_id',$1,true)", [id]);
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,13))", [
        id,
      ]);
      const result = await db.query(
        `INSERT INTO storage_requests ("designerId","requestedLimit")
      SELECT "designerId",$2::bigint FROM storage_usage WHERE "designerId"=$1 AND "limitBytes"<$2::bigint
      ON CONFLICT DO NOTHING RETURNING id`,
        [id, mb * 1000000],
      );
      if (!result.rowCount) throw new ConflictException();
      await db.query("COMMIT");
      return { ok: true };
    } catch (e) {
      await db.query("ROLLBACK");
      throw e;
    } finally {
      db.release();
    }
  }
  @Get()
  @Header("Cache-Control", "private, no-store")
  async read(
    @Headers("cookie") cookie: string,
    @Query("q") q?: string,
    @Query("page") page?: string,
  ) {
    const user = await this.auth.current(cookie);
    if (!this.pool) throw new ServiceUnavailableException();
    const search =
      typeof q === "string" ? q.trim().toUpperCase().slice(0, 150) : "";
    const offset =
      typeof page === "string" && /^\d{1,7}$/.test(page)
        ? Number(page) * 12
        : 0;
    const db = await this.pool.connect();
    try {
      await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
      await db.query("SELECT set_config('app.designer_id',$1,true)", [user.id]);
      const {
        rows: [counts],
      } = await db.query(
        `
 SELECT (u."originalBytes"+u."sharedBytes")::float8 AS used,u."limitBytes"::float8 AS capacity,
 (SELECT count(*)::int FROM designs WHERE "designerId"=$1 AND "deletedAt" IS NULL) AS designs,
 (SELECT count(*)::int FROM traders WHERE "designerId"=$1 AND "archivedAt" IS NULL) AS traders,
 (SELECT count(*)::int FROM share_links WHERE "designerId"=$1 AND "revokedAt" IS NULL AND downloads<3 AND "expiresAt">now()) AS active
 FROM storage_usage u WHERE u."designerId"=$1`,
        [user.id],
      );
      const { rows: requests } = await db.query(
        `SELECT ("requestedLimit"/1000000.0)::float8 mb,decision,"createdAt","decidedAt" FROM storage_requests WHERE "designerId"=$1 ORDER BY "createdAt" DESC LIMIT 5`,
        [user.id],
      );
      if (!counts) throw new ServiceUnavailableException();
      const {
        rows: [week],
      } = await db.query(
        `
 SELECT count(DISTINCT "designId")::int AS designs,count(*)::int AS events,
 count(*) FILTER (WHERE "createdAt">=date_trunc('day',now(),'Asia/Kolkata'))::int AS today
 FROM shares WHERE "designerId"=$1 AND "createdAt">=date_trunc('week',now(),'Asia/Kolkata') AND "createdAt"<=now()`,
        [user.id],
      );
      const { rows: links } = await db.query(
        `
 SELECT s."designCode" AS code,l."expiresAt",l.downloads
 FROM share_links l JOIN shares s ON s.id=l."shareId" AND s."designerId"=l."designerId"
 WHERE l."designerId"=$1 AND l."revokedAt" IS NULL AND l.downloads<3 AND l."expiresAt">now()
 ORDER BY l."expiresAt",s.id LIMIT 5`,
        [user.id],
      );
      const { rows } = await db.query(
        `
 SELECT d.id AS uuid,d.code AS id,d."createdAt",i."thumbnailKey",
 (SELECT count(*)::int FROM shares s WHERE s."designerId"=$1 AND s."designId"=d.id) AS shares
 FROM designs d LEFT JOIN design_images i ON i."designId"=d.id AND i."designerId"=d."designerId"
 WHERE d."designerId"=$1 AND d."deletedAt" IS NULL AND strpos(d.code,$2)>0
 ORDER BY d."createdAt" DESC,d.id DESC LIMIT 13 OFFSET $3`,
        [user.id, search, offset],
      );
      await db.query("COMMIT");
      const gallery = await Promise.all(
        rows.slice(0, 12).map(async ({ thumbnailKey, ...item }) => {
          const src =
            this.storage && thumbnailKey
              ? await getSignedUrl(
                  this.storage,
                  new GetObjectCommand({
                    Bucket: R2_BUCKET,
                    Key: thumbnailKey,
                  }),
                  { expiresIn: 300 },
                )
              : null;
          return { ...item, src };
        }),
      );
      return {
        user,
        requests,
        counts,
        week,
        links,
        gallery,
        more: rows.length > 12,
      };
    } catch (e) {
      await db.query("ROLLBACK");
      throw e;
    } finally {
      db.release();
    }
  }
}
