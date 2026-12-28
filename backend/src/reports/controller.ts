import {
  Controller,
  Get,
  Headers,
  Query,
  Header,
  StreamableFile,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Pool, PoolClient } from "pg";
import { AuthStore, origin } from "../auth/core";
import { Report, Entry, pdf } from "./pdf";
import { writeFile } from "node:fs/promises";

const day = 86400000;
const date = (v: number) => new Date(v).toISOString().slice(0, 10);
export function dueWeek(now: Date) {
  // Monday 09:00 IST is Monday 03:30 UTC. Anchor the week there.
  const shifted = new Date(now.getTime() - 210 * 60000);
  return date(shifted.getTime() - (((shifted.getUTCDay() + 6) % 7) + 7) * day);
}
export async function snapshot(
  db: PoolClient,
  id: string,
  week: string,
): Promise<Report> {
  const start = new Date(week + "T00:00:00+05:30");
  const end = new Date(start.getTime() + 7 * day);
  const { rows } = await db.query<Entry>(
    `SELECT s."designCode" design,s."shopName" shop,s."traderNumber" phone,
 to_char(s."createdAt" AT TIME ZONE 'Asia/Kolkata','DD Mon HH24:MI:SS') time,
 CASE WHEN s.method='LINK' THEN (SELECT count(*)::int FROM share_links l JOIN download_logs dl ON dl."linkId"=l.id AND dl."designerId"=l."designerId" WHERE l."designerId"=$1 AND l."shareId"=s.id AND dl."createdAt"<$3) END downloads,
 EXISTS(SELECT 1 FROM shares prev WHERE prev."designerId"=$1 AND prev."designId"=s."designId" AND prev."traderId"=s."traderId" AND (prev."createdAt",prev.id)<(s."createdAt",s.id)) AS repeat
 FROM shares s WHERE s."designerId"=$1 AND s."createdAt">=$2 AND s."createdAt"<$3 ORDER BY s."createdAt",s.id`,
    [id, start, end],
  );
  return {
    week,
    end: date(Date.parse(week) + 6 * day),
    designs: new Set(rows.map((r) => r.design)).size,
    repeats: rows.filter((r) => r.repeat).length,
    downloads: rows.reduce((n, r) => n + (r.downloads ?? 0), 0),
    rows,
  };
}
async function send(log: { id: string; recipient: string }, r: Report) {
  const { RESEND_API_KEY, MAIL_FROM, NODE_ENV, TEST_MAIL_DIR } = process.env;
  const message = {
    from: MAIL_FROM,
    to: [log.recipient],
    subject: "TrapButi | Weekly report " + r.week + " to " + r.end,
    text: [
      r.designs +
        " designs • " +
        r.rows.length +
        " shares • " +
        r.repeats +
        " repeat shares • " +
        r.downloads +
        " link downloads",
      "See your private report: " + origin + "/dashboard#history",
      "Link downloads count starts through Sunday IST. Direct PNG delivery is untracked.",
    ].join("\n"),
    attachments: [
      {
        filename: "TrapButi-" + r.week + ".pdf",
        content: (await pdf(r)).toString("base64"),
      },
    ],
  };
  if (NODE_ENV === "test") {
    if (!TEST_MAIL_DIR) throw Error();
    await writeFile(
      TEST_MAIL_DIR + "/" + log.id + ".json",
      JSON.stringify(message),
      { mode: 0o600 },
    );
    return log.id;
  }
  if (!RESEND_API_KEY || !MAIL_FROM) throw Error();
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(15000),
    headers: {
      Authorization: "Bearer " + RESEND_API_KEY,
      "Content-Type": "application/json",
      "Idempotency-Key": "weekly/" + log.id,
    },
    body: JSON.stringify(message),
  });
  if (!response.ok) throw Error();
  const result = await response.json();
  if (!result.id) throw Error();
  return result.id;
}
@Controller("reports")
export class ReportsController {
  constructor(private auth: AuthStore) {}
  private pool = process.env.REPORTS_DATABASE_URL
    ? new Pool({ connectionString: process.env.REPORTS_DATABASE_URL, max: 5 })
    : null;
  private timer?: NodeJS.Timeout;
  private running = false;
  onModuleInit() {
    if (!this.pool || process.env.NODE_ENV === "test") return;
    const tick = () => {
      void this.run().catch(() => console.error("Weekly reports unavailable"));
    };
    tick();
    const quarterHour = 900000;
    const schedule = () => {
      this.timer = setTimeout(
        () => {
          tick();
          schedule();
        },
        quarterHour - (Date.now() % quarterHour),
      );
    };
    schedule();
  }
  async onModuleDestroy() {
    clearTimeout(this.timer);
    await this.pool?.end();
  }
  private async scoped<T>(owner: string, fn: (db: PoolClient) => Promise<T>) {
    if (!this.pool) throw new ServiceUnavailableException();
    const db = await this.pool.connect();
    try {
      await db.query("BEGIN");
      await db.query("SELECT set_config('app.designer_id',$1,true)", [owner]);
      const value = await fn(db);
      await db.query("COMMIT");
      return value;
    } catch (e) {
      await db.query("ROLLBACK");
      throw e;
    } finally {
      db.release();
    }
  }
  async run(now = new Date()) {
    if (!this.pool || this.running) return;
    this.running = true;
    try {
      const week = dueWeek(now);
      await this.pool.query(
        "DELETE FROM weekly_reports WHERE \"createdAt\"<=now()-interval '1 year'",
      );
      const { rows } = await this.pool.query(
        `SELECT id,email FROM designers WHERE status='ACTIVE' AND "createdAt"<($1::date+7)::timestamp AT TIME ZONE 'Asia/Kolkata'`,
        [week],
      );
      for (const user of rows) {
        try {
          await this.scoped(user.id, async (db) => {
            const exists = await db.query(
              'SELECT 1 FROM weekly_reports WHERE "designerId"=$1 AND "weekStart"=$2',
              [user.id, week],
            );
            if (exists.rowCount) return;
            const report = await snapshot(db, user.id, week);
            const {
              rows: [saved],
            } = await db.query(
              'INSERT INTO weekly_reports ("designerId","weekStart",body) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id',
              [user.id, week, JSON.stringify(report)],
            );
            if (saved)
              await db.query(
                `INSERT INTO email_logs ("designerId","reportId",recipient,purpose) VALUES ($1,$2,$3,'WEEKLY')`,
                [user.id, saved.id, user.email],
              );
          });
          await this.scoped(user.id, async (db) => {
            const {
              rows: [mail],
            } = await db.query(
              `SELECT e.id,e.recipient,w.body FROM email_logs e JOIN weekly_reports w ON w.id=e."reportId" AND w."designerId"=e."designerId"
 WHERE e."designerId"=$1 AND w."weekStart"=$2 AND e.recipient=$3 AND e.purpose='WEEKLY' AND (e.status='QUEUED' OR (e.status='FAILED' AND e."updatedAt"<now()-interval '14 minutes')) FOR UPDATE OF e SKIP LOCKED`,
              [user.id, week, user.email],
            );
            if (!mail) return;
            let provider;
            try {
              provider = await send(mail, JSON.parse(mail.body));
            } catch {
              console.error("Weekly email failed");
            }
            await db.query(
              `UPDATE email_logs SET status=$2,"updatedAt"=now(),"providerId"=$3,"sentAt"=CASE WHEN $3::text IS NULL THEN NULL ELSE now() END WHERE id=$1`,
              [mail.id, provider ? "SENT" : "FAILED", provider],
            );
          });
        } catch (e) {
          console.error("Report job failed", (e as { code?: string }).code);
          if (process.env.NODE_ENV === "test") throw e;
        }
      }
    } finally {
      this.running = false;
    }
  }
  @Get()
  @Header("Cache-Control", "private, no-store")
  async read(
    @Headers("cookie") cookie: string,
    @Query("week") week?: string,
    @Query("pdf") download?: string,
  ) {
    const { id } = await this.auth.current(cookie);
    return this.scoped(id, async (db) => {
      const { rows } = await db.query(
        `SELECT "weekStart"::text week FROM weekly_reports WHERE "designerId"=$1 AND "createdAt">now()-interval '1 year' ORDER BY "weekStart" DESC`,
        [id],
      );
      const weeks: string[] = rows.map((x) => x.week);
      const selected = week || weeks[0];
      if (!selected && !download) return { weeks };
      if (!weeks.includes(selected)) throw new NotFoundException();
      const {
        rows: [row],
      } = await db.query(
        'SELECT body FROM weekly_reports WHERE "designerId"=$1 AND "weekStart"=$2',
        [id, selected],
      );
      if (!row) throw new NotFoundException();
      const report: Report = JSON.parse(row.body);
      if (download === "1")
        return new StreamableFile(await pdf(report), {
          type: "application/pdf",
          disposition: 'attachment; filename="TrapButi-' + selected + '.pdf"',
        });
      return { weeks, report };
    });
  }
}
