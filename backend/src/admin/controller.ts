import { config as loadEnv } from "dotenv";
import {
  Controller,
  Get,
  Post,
  Headers,
  Res,
  Body,
  UnauthorizedException,
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
  UseGuards,
  Header,
} from "@nestjs/common";
import { Throttle, ThrottlerGuard } from "@nestjs/throttler";
import { ApiExcludeController } from "@nestjs/swagger";
import type { Response } from "express";
import { Pool } from "pg";
import { parse } from "cookie";
import { TOTP } from "otpauth";
import { OriginGuard } from "../auth/controller";
import {
  secure,
  digest,
  token,
  matches,
  hash,
  value,
  emailOf,
} from "../auth/core";

const cookieName = secure ? "__Host-tb-admin" : "tb-admin";
const options = {
  secure,
  httpOnly: true,
  path: "/",
  sameSite: "strict" as const,
};
loadEnv({ path: ".env.admin", quiet: true });
const config = process.env;
function session(secret: string) {
  return digest(
    [
      config.ADMIN_EMAIL,
      config.ADMIN_PASSWORD_HASH,
      config.ADMIN_TOTP_SECRET,
      secret,
    ].join("|"),
  );
}
function requireId(id: string) {
  if (
    typeof id !== "string" ||
    !/^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.test(
      id,
    )
  )
    throw new BadRequestException();
  return id;
}
@ApiExcludeController()
@Controller("admin")
@UseGuards(OriginGuard, ThrottlerGuard)
export class AdminController {
  private pool = config.ADMIN_DATABASE_URL
    ? new Pool({ connectionString: config.ADMIN_DATABASE_URL, max: 5 })
    : null;
  async onModuleDestroy() {
    await this.pool?.end();
  }
  private db() {
    if (
      !this.pool ||
      !config.ADMIN_EMAIL ||
      !config.ADMIN_PASSWORD_HASH ||
      !config.ADMIN_TOTP_SECRET
    )
      throw new ServiceUnavailableException("Admin is not configured");
    return this.pool;
  }
  private async authorize(cookie = "") {
    const secret = parse(cookie)[cookieName];
    if (!secret) throw new UnauthorizedException();
    const result = await this.db().query(
      'SELECT id FROM admin_login WHERE "sessionHash"=$1 AND "expiresAt">now()',
      [session(secret)],
    );
    if (!result.rowCount) throw new UnauthorizedException();
    return session(secret);
  }
  @Post("login")
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async login(
    @Body() b: Record<string, string>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const db = this.db();
    if (
      !b ||
      typeof b.password !== "string" ||
      b.password.length > 128 ||
      typeof b.code !== "string" ||
      !/^\d{6}$/.test(b.code) ||
      !(await matches(b.password, config.ADMIN_PASSWORD_HASH!)) ||
      emailOf(b.email) !== config.ADMIN_EMAIL!.toLowerCase()
    )
      throw new UnauthorizedException();
    const timestamp = Date.now();
    const delta = new TOTP({
      secret: config.ADMIN_TOTP_SECRET!,
      period: 30,
      digits: 6,
    }).validate({ token: b.code, window: 1, timestamp });
    if (delta === null) throw new UnauthorizedException();
    const secret = token();
    const result = await db.query(
      `INSERT INTO admin_login VALUES (1,$1,$2,now()+interval '30 minutes')
 ON CONFLICT(id) DO UPDATE SET "lastStep"=excluded."lastStep","sessionHash"=excluded."sessionHash","expiresAt"=excluded."expiresAt"
 WHERE admin_login."lastStep"<excluded."lastStep"`,
      [Math.floor(timestamp / 30000) + delta, session(secret)],
    );
    if (!result.rowCount) throw new UnauthorizedException();
    res.cookie(cookieName, secret, { ...options, maxAge: 1800000 });
    return { ok: true };
  }
  @Post("logout")
  async logout(
    @Headers("cookie") cookie: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const key = await this.authorize(cookie);
    await this.db().query(
      'UPDATE admin_login SET "expiresAt"=now() WHERE "sessionHash"=$1',
      [key],
    );
    res.clearCookie(cookieName, options);
    return { ok: true };
  }
  @Get("accounts")
  @Header("Cache-Control", "no-store")
  @Throttle({ default: { limit: 150, ttl: 60000 } })
  async accounts(@Headers("cookie") cookie: string) {
    await this.authorize(cookie);
    const { rows } = await this.db()
      .query(`SELECT d.id,d."fullName",d.email,d.company,d.whatsapp,d.status,d."createdAt",d."purgeAt",
 u."limitBytes",(u."originalBytes"+u."sharedBytes") AS used,
 COALESCE((SELECT json_agg(json_build_object('id',r.id,'createdAt',r."createdAt",'mb',r."requestedLimit"/1000000.0)) FROM storage_requests r WHERE r."designerId"=d.id AND decision='PENDING'),'[]') AS requests
 FROM designers d JOIN storage_usage u ON d.id=u."designerId" ORDER BY d."createdAt" DESC`);
    return rows;
  }
  @Post("manage")
  async manage(
    @Headers("cookie") cookie: string,
    @Body() b: Record<string, string>,
  ) {
    await this.authorize(cookie);
    const action = value(b?.action),
      client = await this.db().connect();
    try {
      await client.query("BEGIN");
      let id: string;
      if (action === "create") {
        const phone = value(b.whatsapp, 30)
          .replace(/[ ()-]/g, "")
          .replace(/^([6-9]\d{9})$/, "+91$1");
        if (!/^\+[1-9]\d{6,14}$/.test(phone)) throw new BadRequestException();
        const result = await client.query(
          `INSERT INTO designers ("fullName",email,whatsapp,company,"passwordHash",status,"approvedAt") VALUES ($1,$2,$3,$4,$5,'ACTIVE',now()) RETURNING id`,
          [
            value(b.fullName),
            emailOf(b.email),
            phone,
            b.company ? value(b.company) : null,
            await hash(token()),
          ],
        );
        id = result.rows[0].id;
      } else {
        id = requireId(b.id);
        const {
          rows: [d],
        } = await client.query(
          'SELECT status,"previousStatus","purgeAt">now() AS recoverable FROM designers WHERE id=$1 FOR UPDATE',
          [id],
        );
        if (!d || (d.status === "DELETED" && action !== "restore"))
          throw new ConflictException();
        if (["quota", "grant", "decline"].includes(action)) {
          await client.query(
            "SELECT pg_advisory_xact_lock(hashtextextended($1,13))",
            [id.toLowerCase()],
          );
          let limit = Number(b.mb) * 1000000;
          if (action !== "quota") {
            const {
              rows: [request],
            } = await client.query(
              `UPDATE storage_requests SET decision=$1,"decidedAt"=now(),"updatedAt"=now() WHERE id=$2 AND "designerId"=$3 AND decision='PENDING' RETURNING "requestedLimit"`,
              [
                action === "grant" ? "APPROVED" : "REJECTED",
                requireId(b.request),
                id,
              ],
            );
            if (!request) throw new ConflictException();
            limit = Number(request.requestedLimit);
          }
          if (action !== "decline") {
            if (!Number.isSafeInteger(limit) || limit <= 0)
              throw new BadRequestException();
            const result = await client.query(
              `UPDATE storage_usage SET "limitBytes"=$1,"updatedAt"=now() WHERE "designerId"=$2 AND "originalBytes"+"sharedBytes"<=$1 AND ($3::boolean OR "limitBytes"<$1)`,
              [limit, id, action === "quota"],
            );
            if (!result.rowCount) throw new ConflictException("Invalid quota");
            if (action === "quota")
              await client.query(
                `UPDATE storage_requests SET decision='APPROVED',"decidedAt"=now(),"updatedAt"=now() WHERE "designerId"=$1 AND decision='PENDING' AND "requestedLimit"<=$2`,
                [id, limit],
              );
          }
        } else {
          let next: string;
          if (action === "approve" && d.status === "PENDING") next = "ACTIVE";
          else if (action === "reject" && d.status === "PENDING")
            next = "REJECTED";
          else if (action === "suspend" && d.status === "ACTIVE")
            next = "SUSPENDED";
          else if (action === "reactivate" && d.status === "SUSPENDED")
            next = "ACTIVE";
          else if (action === "delete") next = "DELETED";
          else if (
            action === "restore" &&
            d.status === "DELETED" &&
            d.recoverable
          )
            next = d.previousStatus || "PENDING";
          else throw new ConflictException();
          await client.query(
            `UPDATE designers SET status=$1,"updatedAt"=now(),
 "approvedAt"=CASE WHEN $2 THEN now() ELSE "approvedAt" END,
 "previousStatus"=CASE WHEN $3 THEN status END,
 "deletedAt"=CASE WHEN $3 THEN now() END,
 "purgeAt"=CASE WHEN $3 THEN now()+interval '720 hours' END WHERE id=$4`,
            [next, action === "approve", action === "delete", id],
          );
          if (next !== "ACTIVE") {
            await client.query(
              'UPDATE sessions SET "revokedAt"=now() WHERE "designerId"=$1',
              [id],
            );
            await client.query(
              'UPDATE password_otps SET "consumedAt"=now() WHERE "designerId"=$1',
              [id],
            );
          }
        }
      }
      await client.query(
        `INSERT INTO audit_logs ("designerId",actor,action) VALUES ($1,'ADMIN',$2)`,
        [id, action.toUpperCase()],
      );
      await client.query("COMMIT");
      return { ok: true };
    } catch (e) {
      await client.query("ROLLBACK");
      if ((e as { code?: string }).code === "23505")
        throw new ConflictException("Email already registered");
      throw e;
    } finally {
      client.release();
    }
  }
}
