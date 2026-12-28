import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import pg from "pg";
import { ReportsController, dueWeek } from "../dist/reports/controller.js";
import { AuthStore, token, digest, cookieName } from "../dist/auth/core.js";
const {
  DATABASE_URL,
  REPORTS_DATABASE_URL,
  AUTH_DATABASE_URL,
  TEST_MAIL_DIR,
  NODE_ENV,
} = process.env;
assert(NODE_ENV === "test" && TEST_MAIL_DIR);
for (const url of [DATABASE_URL, REPORTS_DATABASE_URL, AUTH_DATABASE_URL])
  assert(new URL(url).pathname.endsWith("_test"));
assert.equal(dueWeek(new Date("2026-01-05T03:29:59Z")), "2025-12-22");
const monday = new Date("2026-01-05T03:30:00Z");
assert.equal(dueWeek(monday), "2025-12-29");
const db = new pg.Client({ connectionString: DATABASE_URL });
await db.connect();
const auth = new AuthStore(),
  app = new ReportsController(auth);
const ids = [];
const one = async (sql, ...args) => (await db.query(sql, args)).rows[0];
async function designer() {
  const secret = token(),
    email = randomUUID() + "@example.invalid";
  const { id } = await one(
    `INSERT INTO designers ("createdAt","fullName",email,whatsapp,"passwordHash",status) VALUES ('2025-12-01','Aditi Sharma',$1,'+919876543210','fixture','ACTIVE') RETURNING id`,
    email,
  );
  ids.push(id);
  await one(
    `INSERT INTO sessions ("designerId","tokenHash","expiresAt") VALUES ($1,$2,now()+interval '1 hour')`,
    id,
    digest(secret),
  );
  return { id, email, cookie: cookieName + "=" + secret };
}
try {
  const a = await designer(),
    b = await designer();
  const { id } = a;
  const trader = await one(
    `INSERT INTO traders ("designerId",number,"shopName") VALUES ($1,'+919000000001','Awadh Fabrics') RETURNING id`,
    id,
  );
  const design = await one(
    `INSERT INTO designs ("designerId",code) VALUES ($1,'D001') RETURNING id`,
    id,
  );
  for (const time of [
    "2025-12-29 00:00:00",
    "2026-01-04 23:59:59",
    "2026-01-05 00:00:00",
  ]) {
    const link = time.includes("23:59");
    const share = await one(
      `INSERT INTO shares ("designerId","designId","traderId","createdAt",method,"designCode","shopName","traderNumber") VALUES ($1,$2,$3,$4,$5,'D001','अवध / Awadh Fabrics','+919000000001') RETURNING id`,
      id,
      design.id,
      trader.id,
      time + "+05:30",
      link ? "LINK" : "PNG",
    );
    if (link) {
      const l = await one(
        `INSERT INTO share_links ("designerId","shareId","tokenHash","passwordHash") VALUES ($1,$2,$3,$4) RETURNING id`,
        id,
        share.id,
        digest(token()),
        digest(token()),
      );
      await one(
        `INSERT INTO download_logs ("designerId","linkId","createdAt") VALUES ($1,$2,'2026-01-04 23:59:59+05:30'),($1,$2,'2026-01-05 00:01+05:30')`,
        id,
        l.id,
      );
    }
  }
  await one(
    `INSERT INTO weekly_reports ("designerId","createdAt","weekStart",body) VALUES ($1,now()-interval '13 months','2024-01-01','{}')`,
    id,
  );
  await app.run(monday);
  await app.run(monday);
  const { weeks, report } = await app.read(a.cookie);
  assert.deepEqual(weeks, ["2025-12-29"]);
  assert.deepEqual(
    [report.designs, report.repeats, report.downloads, report.rows.length],
    [1, 1, 1, 2],
  );
  assert.equal(report.rows[0].downloads, null);
  assert.equal((await app.read(b.cookie)).report.rows.length, 0);
  await assert.rejects(app.read(""));
  await assert.rejects(app.read(a.cookie, "2024-01-01"));
  const logs = (
    await db.query('SELECT * FROM email_logs WHERE "designerId"=$1', [id])
  ).rows;
  assert.equal(logs.length, 1);
  assert.equal(logs[0].status, "SENT");
  const mail = JSON.parse(
    await readFile(TEST_MAIL_DIR + "/" + logs[0].id + ".json"),
  );
  assert.deepEqual(mail.to, [a.email]);
  assert.equal(
    Buffer.from(mail.attachments[0].content, "base64")
      .subarray(0, 4)
      .toString(),
    "%PDF",
  );
  assert.equal(
    (
      await one(
        'SELECT count(*)::int n FROM weekly_reports WHERE "designerId"=$1',
        id,
      )
    ).n,
    1,
  );
  console.log("Weekly reports passed");
} finally {
  await one("DELETE FROM designers WHERE id=ANY($1::uuid[])", ids);
  await db.end();
  await app.onModuleDestroy();
  await auth.onModuleDestroy();
}
