import {
  Body,
  Controller,
  Get,
  Post,
  Headers,
  Res,
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
  UseGuards,
  Header,
  CanActivate,
  ExecutionContext,
  Injectable,
} from "@nestjs/common";
import { ThrottlerGuard, Throttle } from "@nestjs/throttler";
import type { Response } from "express";
import { randomInt } from "node:crypto";
import {
  AuthStore,
  origin,
  secure,
  cookieName,
  sessionHash,
  hash,
  matches,
  token,
  digest,
  later,
  value,
  emailOf,
  passwordOf,
} from "./core";

type Form = Record<string, string>;
const options = { httpOnly: true, secure, sameSite: "lax" as const, path: "/" };
@Injectable()
export class OriginGuard implements CanActivate {
  canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    return (
      req.method === "GET" ||
      (req.headers.origin === origin && !!req.is("application/json"))
    );
  }
}
@Controller("auth")
@UseGuards(OriginGuard, ThrottlerGuard)
export class AuthController {
  constructor(private db: AuthStore) {}
  @Get("me")
  @Header("Cache-Control", "no-store")
  @Throttle({ default: { limit: 240, ttl: 60000 } })
  me(@Headers("cookie") cookie: string) {
    return this.db.current(cookie);
  }
  @Post("profile")
  async profile(@Headers("cookie") cookie: string, @Body() b: Form) {
    const { id } = await this.db.current(cookie);
    const fullName = value(b?.fullName),
      company = b.company ? value(b.company) : null;
    const whatsapp = value(b.whatsapp, 30)
      .replace(/[ ()-]/g, "")
      .replace(/^([6-9]\d{9})$/, "+91$1");
    if (!/^\+[1-9]\d{6,14}$/.test(whatsapp)) throw new BadRequestException();
    await this.db.$transaction(async (tx) => {
      const result = await tx.designer.updateMany({
        where: { id, status: "ACTIVE" },
        data: { fullName, company, whatsapp },
      });
      if (!result.count) throw new UnauthorizedException();
      await tx.auditLog.create({
        data: { designerId: id, actor: "DESIGNER", action: "PROFILE_UPDATED" },
      });
    });
    return { ok: true };
  }
  @Post("preferences")
  async preferences(@Headers("cookie") cookie: string, @Body() b: Form) {
    const { id } = await this.db.current(cookie);
    const language = b?.language,
      theme = b?.theme;
    if (
      (language !== "EN" && language !== "HI") ||
      (theme !== "LIGHT" && theme !== "DARK")
    )
      throw new BadRequestException();
    await this.db.designerPreference.update({
      where: { designerId: id },
      data: { language, theme },
    });
    return { ok: true };
  }
  @Post("password")
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async changePassword(
    @Headers("cookie") cookie: string,
    @Body() b: Form,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { id } = await this.db.current(cookie);
    const next = passwordOf(b);
    if (
      typeof b.current !== "string" ||
      b.current.length > 128 ||
      next === b.current
    )
      throw new BadRequestException();
    const owner = await this.db.designer.findUnique({
      where: { id },
      select: { passwordHash: true },
    });
    if (!owner || !(await matches(b.current, owner.passwordHash)))
      throw new ForbiddenException();
    const passwordHash = await hash(next);
    await this.db.$transaction(async (tx) => {
      const result = await tx.designer.updateMany({
        where: { id, passwordHash: owner.passwordHash, status: "ACTIVE" },
        data: { passwordHash },
      });
      if (!result.count) throw new UnauthorizedException();
      const now = new Date();
      await tx.session.updateMany({
        where: { designerId: id, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.passwordOtp.updateMany({
        where: { designerId: id, consumedAt: null },
        data: { consumedAt: now },
      });
      await tx.auditLog.create({
        data: { designerId: id, actor: "DESIGNER", action: "PASSWORD_CHANGED" },
      });
    });
    res.clearCookie(cookieName, options);
    return { ok: true };
  }
  @Post("register")
  async register(@Body() b: Form) {
    const email = emailOf(b?.email),
      fullName = value(b.fullName),
      whatsapp = value(b.whatsapp, 30)
        .replace(/[ ()-]/g, "")
        .replace(/^([6-9]\d{9})$/, "+91$1");
    if (!/^\+[1-9]\d{6,14}$/.test(whatsapp))
      throw new BadRequestException("Invalid mobile number");
    const company = b.company ? value(b.company) : null,
      passwordHash = await hash(passwordOf(b));
    await this.db.$transaction(async (tx) => {
      if (b.invite) {
        const result = await tx.invitation.updateMany({
          where: {
            email,
            tokenHash: digest(value(b.invite)),
            acceptedAt: null,
            expiresAt: { gt: new Date() },
            designer: { status: "ACTIVE" },
          },
          data: { acceptedAt: new Date() },
        });
        if (!result.count)
          throw new BadRequestException(
            "Invitation unavailable or email mismatch",
          );
      }
      await tx.designer.createMany({
        data: [{ fullName, email, whatsapp, company, passwordHash }],
        skipDuplicates: true,
      });
    });
    return { pending: true };
  }
  @Post("login")
  async login(@Body() b: Form, @Res({ passthrough: true }) res: Response) {
    const email = emailOf(b?.email);
    value(b.password, 128);
    const user = await this.db.designer.findUnique({ where: { email } });
    const valid = await matches(
      b.password,
      user?.passwordHash || "0".repeat(64) + ":" + "0".repeat(128),
    );
    if (!valid || !user) throw new UnauthorizedException();
    if (user.status === "PENDING") return { pending: true };
    if (user.status !== "ACTIVE") throw new ForbiddenException();
    const secret = token();
    await this.db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        unknown[]
      >`SELECT id FROM designers WHERE id=${user.id}::uuid AND status='ACTIVE' AND "passwordHash"=${user.passwordHash} FOR UPDATE`;
      if (!rows.length) throw new UnauthorizedException();
      await tx.session.create({
        data: {
          designerId: user.id,
          tokenHash: digest(secret),
          expiresAt: later(43200),
        },
      });
      await tx.auditLog.create({
        data: { designerId: user.id, actor: "DESIGNER", action: "LOGIN" },
      });
    });
    res.cookie(cookieName, secret, { ...options, maxAge: 43200000 });
    return { ok: true };
  }
  @Post("logout")
  async logout(
    @Headers("cookie") cookie: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.db.session.updateMany({
      where: { tokenHash: sessionHash(cookie), revokedAt: null },
      data: { revokedAt: new Date() },
    });
    res.clearCookie(cookieName, options);
    return { ok: true };
  }
  @Post("invite")
  async invite(@Headers("cookie") cookie: string, @Body() b: Form) {
    const user = await this.db.current(cookie),
      email = emailOf(b?.email);
    if (user.email === email) throw new BadRequestException();
    const key = token();
    const invitation = await this.db.invitation.create({
      data: {
        email,
        designerId: user.id,
        tokenHash: digest(key),
        expiresAt: later(604800),
      },
    });
    try {
      await this.db.send(
        user.id,
        email,
        "Designer invitation",
        "Register with this email within 7 days. Admin approval is required.\n" +
          origin +
          "/register#invite=" +
          key,
      );
    } catch (e) {
      await this.db.invitation.delete({ where: { id: invitation.id } });
      throw e;
    }
    return { ok: true };
  }
  @Post("forgot")
  async forgot(@Body() b: Form) {
    const email = emailOf(b?.email),
      code = String(randomInt(100000, 1000000));
    const codeHash = await hash(code);
    const otp = await this.db.$transaction(async (tx) => {
      const [owner] = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM designers WHERE email=${email} AND status='ACTIVE' FOR UPDATE`;
      if (!owner) return;
      const designerId = owner.id;
      if (
        await tx.passwordOtp.findFirst({
          where: { designerId, createdAt: { gt: later(-60) } },
        })
      )
        return;
      await tx.passwordOtp.updateMany({
        where: { designerId, consumedAt: null },
        data: { consumedAt: new Date() },
      });
      return tx.passwordOtp.create({
        data: { designerId, codeHash, expiresAt: later(300) },
      });
    });
    if (otp) {
      try {
        await this.db.send(
          otp.designerId,
          email,
          "Password reset",
          "Your TrapButi code is " +
            code +
            ". It expires in 5 minutes. Do not share it.",
        );
      } catch {
        await this.db.passwordOtp.update({
          where: { id: otp.id },
          data: { consumedAt: new Date() },
        });
      }
    }
    return { ok: true };
  }
  @Post("reset")
  async reset(@Body() b: Form) {
    const email = emailOf(b?.email),
      code = value(b.code, 6),
      pw = passwordOf(b);
    if (!/^\d{6}$/.test(code)) throw new BadRequestException();
    const changed = await this.db.$transaction(async (tx) => {
      const [owner] = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM designers WHERE email=${email} AND status='ACTIVE' FOR UPDATE`;
      if (!owner) return false;
      const designerId = owner.id;
      const otp = await tx.passwordOtp.findFirst({
        where: {
          designerId,
          consumedAt: null,
          expiresAt: { gt: new Date() },
          attempts: { lt: 5 },
        },
        orderBy: { createdAt: "desc" },
      });
      if (!otp) return false;
      if (!(await matches(code, otp.codeHash))) {
        await tx.passwordOtp.update({
          where: { id: otp.id },
          data: { attempts: { increment: 1 } },
        });
        return false;
      }
      const now = new Date();
      await tx.passwordOtp.update({
        where: { id: otp.id },
        data: { consumedAt: now },
      });
      await tx.designer.update({
        where: { id: designerId },
        data: { passwordHash: await hash(pw) },
      });
      await tx.session.updateMany({
        where: { designerId, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.auditLog.create({
        data: { designerId, actor: "DESIGNER", action: "PASSWORD_RESET" },
      });
      return true;
    });
    if (!changed) throw new BadRequestException("Invalid or expired code");
    return { ok: true };
  }
}
