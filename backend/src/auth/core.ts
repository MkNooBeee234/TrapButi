import "dotenv/config";
import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import isEmail from "validator/lib/isEmail";
import { parse } from "cookie";

export const origin = process.env.APP_ORIGIN || "http://localhost:3000";
export const secure = origin.startsWith("https://");
export const cookieName = secure ? "__Host-tb" : "tb";
export const token = () => randomBytes(32).toString("hex");
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
export const sessionHash = (cookie = "") =>
  digest(parse(cookie)[cookieName] || "");
export const later = (seconds: number) => new Date(Date.now() + seconds * 1000);
export function value(x: unknown, max = 150) {
  if (typeof x !== "string" || !x.trim() || x.length > max || x.includes("\0"))
    throw new BadRequestException("Invalid field");
  return x.trim();
}
export function emailOf(input: unknown) {
  const email = value(input, 254).toLowerCase();
  if (!isEmail(email)) throw new BadRequestException("Invalid email");
  return email;
}
export function passwordOf(body: Record<string, string>) {
  const pw = body?.password;
  if (
    typeof pw !== "string" ||
    pw.length < 12 ||
    pw.length > 128 ||
    pw !== body.confirm
  )
    throw new BadRequestException("Check password length and confirmation");
  return pw;
}
export async function hash(input: string, salt = token()) {
  const key = await new Promise<Buffer>((resolve, reject) =>
    scrypt(
      input,
      salt,
      64,
      { N: 32768, r: 8, p: 3, maxmem: 67108864 },
      (e, v) => (e ? reject(e) : resolve(v)),
    ),
  );
  return salt + ":" + key.toString("hex");
}
export async function matches(input: string, stored: string) {
  const encoded = await hash(input, stored.split(":")[0]);
  return (
    encoded.length === stored.length &&
    timingSafeEqual(Buffer.from(encoded), Buffer.from(stored))
  );
}
@Injectable()
export class AuthStore extends PrismaClient {
  constructor() {
    const connectionString = process.env.AUTH_DATABASE_URL;
    if (!connectionString) throw Error("Auth database URL required");
    if (
      new URL(origin).origin !== origin ||
      (!secure &&
        !["localhost", "127.0.0.1"].includes(new URL(origin).hostname))
    )
      throw Error("Configure APP_ORIGIN with HTTPS or local HTTP");
    super({ adapter: new PrismaPg({ connectionString }) });
  }
  async onModuleDestroy() {
    await this.$disconnect();
  }
  async current(cookie: string) {
    const session = await this.session.findFirst({
      where: {
        tokenHash: sessionHash(cookie),
        revokedAt: null,
        expiresAt: { gt: new Date() },
        designer: { status: "ACTIVE" },
      },
      select: {
        designer: {
          select: {
            id: true,
            email: true,
            fullName: true,
            company: true,
            whatsapp: true,
            designerPreference: { select: { language: true, theme: true } },
          },
        },
      },
    });
    if (!session) throw new UnauthorizedException();
    return session.designer;
  }
  async send(
    designerId: string,
    recipient: string,
    purpose: string,
    text: string,
  ) {
    const log = await this.emailLog.create({
      data: { designerId, recipient, purpose },
    });
    try {
      let providerId: string | undefined;
      if (process.env.NODE_ENV === "test" && process.env.TEST_MAIL_DIR) {
        const { writeFile } = await import("node:fs/promises");
        await writeFile(
          process.env.TEST_MAIL_DIR + "/" + log.id,
          JSON.stringify({ recipient, text }),
          { mode: 0o600, flag: "wx" },
        );
      } else {
        const { RESEND_API_KEY, MAIL_FROM } = process.env;
        if (!RESEND_API_KEY || !MAIL_FROM) throw Error();
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + RESEND_API_KEY,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: MAIL_FROM,
            to: [recipient],
            subject: "TrapButi · " + purpose,
            text,
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) throw Error();
        providerId = (await response.json()).id;
      }
      await this.emailLog.update({
        where: { id: log.id },
        data: { status: "SENT", sentAt: new Date(), providerId },
      });
    } catch {
      await this.emailLog.update({
        where: { id: log.id },
        data: { status: "FAILED" },
      });
      throw new ServiceUnavailableException("Email delivery unavailable");
    }
  }
}
