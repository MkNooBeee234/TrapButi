import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Header,
  Headers,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  ServiceUnavailableException,
  UseGuards,
} from "@nestjs/common";
import { Pool, PoolClient } from "pg";
import { AuthStore, value } from "../auth/core";
import { OriginGuard } from "../auth/controller";

type Contact = { shopName: string; number: string };
function digits(input: string) {
  return input
    .replace(/[०-९]/g, (n) => String(n.charCodeAt(0) - 2406))
    .replace(/[\s().-]/g, "");
}
function normalize(input: Contact) {
  const shopName = value(input?.shopName).normalize("NFC").replace(/\s+/g, " ");
  const number = digits(value(input?.number, 40)).replace(
    /^(?:0|91)?([6-9]\d{9})$/,
    "+91$1",
  );
  if (
    !/^\+[1-9]\d{6,14}$/.test(number) ||
    (/^\+91/.test(number) && !/^\+91[6-9]\d{9}$/.test(number))
  )
    throw new BadRequestException("number");
  return { shopName, number };
}
const fields = 'id,number,"shopName","archivedAt"';
@Controller("traders")
@UseGuards(OriginGuard)
export class TradersController {
  constructor(private readonly auth: AuthStore) {}
  private readonly pool = process.env.TRADER_DATABASE_URL
    ? new Pool({ connectionString: process.env.TRADER_DATABASE_URL, max: 6 })
    : null;
  async onModuleDestroy() {
    await this.pool?.end();
  }
  private async scoped<T>(
    cookie: string,
    work: (db: PoolClient, owner: string) => Promise<T>,
  ) {
    const { id } = await this.auth.current(cookie);
    if (!this.pool) throw new ServiceUnavailableException();
    const db = await this.pool.connect();
    try {
      await db.query("BEGIN");
      await db.query("SELECT set_config('app.designer_id',$1,true)", [id]);
      const result = await work(db, id);
      await db.query("COMMIT");
      return result;
    } catch (err) {
      await db.query("ROLLBACK");
      if ((err as { code?: string }).code === "23505")
        throw new ConflictException("duplicate");
      throw err;
    } finally {
      db.release();
    }
  }
  @Get()
  @Header("Cache-Control", "private, no-store")
  list(
    @Headers("cookie") cookie: string,
    @Query("q") query = "",
    @Query("archived") archived = "false",
    @Query("page") page = "0",
  ) {
    return this.scoped(cookie, async (db, owner) => {
      if (
        typeof query !== "string" ||
        query.length > 150 ||
        query.includes("\0") ||
        typeof page !== "string" ||
        !/^\d{1,6}$/.test(page)
      )
        throw new BadRequestException();
      const q = query.trim().normalize("NFC");
      const {
        rows: [result],
      } = await db.query(
        `WITH mine AS (
 SELECT ${fields} FROM traders WHERE "designerId"=$1
 ), filtered AS (
 SELECT * FROM mine WHERE ("archivedAt" IS NOT NULL)=$2 AND
 (strpos(lower("shopName"),lower($3))>0 OR ($4<>'' AND strpos(number,$4)>0))
 )
 SELECT (SELECT count(*)::int FROM mine WHERE "archivedAt" IS NULL) active,
 (SELECT count(*)::int FROM mine WHERE "archivedAt" IS NOT NULL) archived,
 (SELECT count(*)::int FROM filtered) total,
 COALESCE((SELECT json_agg(t) FROM (SELECT * FROM filtered ORDER BY lower("shopName"),id LIMIT 20 OFFSET $5) t),'[]') items`,
        [owner, archived === "true", q, digits(q), Number(page) * 20],
      );
      return result;
    });
  }
  @Post()
  create(@Headers("cookie") cookie: string, @Body() body: Contact) {
    return this.scoped(cookie, async (db, owner) => {
      const { number, shopName } = normalize(body);
      const {
        rows: [row],
      } = await db.query(
        `INSERT INTO traders ("designerId",number,"shopName") VALUES ($1,$2,$3) RETURNING ${fields}`,
        [owner, number, shopName],
      );
      return row;
    });
  }
  @Patch(":id")
  change(
    @Headers("cookie") cookie: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: Contact & { action: string },
  ) {
    return this.scoped(cookie, async (db, owner) => {
      const action = body?.action;
      if (!["edit", "archive", "restore"].includes(action))
        throw new BadRequestException();
      const params = [owner, id];
      let assignment =
        action === "restore" ? '"archivedAt"=NULL' : '"archivedAt"=now()';
      if (action === "edit") {
        const { number, shopName } = normalize(body);
        params.push(number, shopName);
        assignment = 'number=$3,"shopName"=$4';
      }
      const {
        rows: [row],
      } = await db.query(
        `UPDATE traders SET ${assignment},"updatedAt"=now()
 WHERE "designerId"=$1 AND id=$2 AND "archivedAt" IS ${action === "restore" ? "NOT " : ""}NULL RETURNING ${fields}`,
        params,
      );
      if (!row) throw new NotFoundException();
      return row;
    });
  }
}
