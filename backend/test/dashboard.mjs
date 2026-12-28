import pg from "pg";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const { PORT, DATABASE_URL, APP_ORIGIN, DASHBOARD_DATABASE_URL } = process.env;
assert(
  process.env.NODE_ENV === "test" &&
    new URL(DATABASE_URL).pathname.endsWith("_test"),
);
const db = new pg.Client({ connectionString: DATABASE_URL });
const reader = new pg.Client({ connectionString: DASHBOARD_DATABASE_URL });
const base = "http://127.0.0.1:" + PORT + "/api/";
await db.connect();
await reader.connect();
const ids = [];
async function fixture(name) {
  const email = randomUUID() + "@example.invalid",
    password = randomUUID();
  const body = JSON.stringify({
    email,
    fullName: name,
    password,
    confirm: password,
    whatsapp: "9876543210",
  });
  const post = (action) =>
    fetch(base + "auth/" + action, {
      method: "POST",
      headers: { origin: APP_ORIGIN, "content-type": "application/json" },
      body,
    });
  assert.equal((await post("register")).status, 201);
  const {
    rows: [{ id }],
  } = await db.query(
    "UPDATE designers SET status='ACTIVE' WHERE email=$1 RETURNING id",
    [email],
  );
  ids.push(id);
  const cookie = (await post("login")).headers.get("set-cookie").split(";")[0];
  return {
    id,
    request: (mb) =>
      fetch(base + "dashboard/storage", {
        method: "POST",
        headers: {
          cookie,
          origin: APP_ORIGIN,
          "content-type": "application/json",
        },
        body: JSON.stringify({ mb }),
      }),
    read: async (search = "") => {
      const response = await fetch(base + "dashboard" + search, {
        headers: { cookie },
      });
      assert.equal(response.status, 200);
      assert.match(response.headers.get("cache-control"), /no-store/);
      return response.json();
    },
  };
}
try {
  assert.equal((await fetch(base + "dashboard")).status, 401);
  const a = await fixture("Designer One"),
    b = await fixture("Designer Two");
  const {
    rows: [design],
  } = await db.query(
    `INSERT INTO designs ("designerId",code) VALUES ($1,'D001') RETURNING id`,
    [a.id],
  );
  await db.query(
    `INSERT INTO design_images ("designerId","designId","objectKey","thumbnailKey",bytes,"mimeType") VALUES ($1,$2,$3,$4,2000000,'image/jpeg')`,
    [a.id, design.id, randomUUID(), randomUUID()],
  );
  await db.query(
    `INSERT INTO designs ("designerId",code,"deletedAt") VALUES ($1,'REMOVED',now())`,
    [a.id],
  );
  const {
    rows: [trader],
  } = await db.query(
    `INSERT INTO traders ("designerId",number,"shopName") VALUES ($1,'+919999999999','Store') RETURNING id`,
    [a.id],
  );
  await db.query(
    `INSERT INTO traders ("designerId",number,"shopName","archivedAt") VALUES ($1,'+919999999998','Archive',now())`,
    [a.id],
  );
  for (let i = 0; i < 5; i++) {
    const {
      rows: [share],
    } = await db.query(
      `INSERT INTO shares ("designerId","designId","traderId",method,"designCode","traderNumber","shopName","createdAt")
 VALUES ($1,$2,$3,'LINK','D001','+919999999999','Store',CASE WHEN $4 THEN date_trunc('week',now(),'Asia/Kolkata')-interval '1 second' ELSE now() END) RETURNING id`,
      [a.id, design.id, trader.id, i === 4],
    );
    if (i === 4) continue;
    await db.query(
      `INSERT INTO share_links ("designerId","shareId","passwordHash","tokenHash",downloads,"revokedAt","createdAt","expiresAt")
 VALUES ($1,$2,'test',$3,$4,CASE WHEN $5 THEN now() END,now()-$6::interval,now()+interval '24 hours'-$6::interval)`,
      [
        a.id,
        share.id,
        randomUUID(),
        i === 1 ? 3 : 0,
        i === 2,
        i === 3 ? "25 hours" : "0 hours",
      ],
    );
    await db.query(
      `INSERT INTO shared_images ("designerId","shareId","objectKey",bytes) VALUES ($1,$2,$3,1000000)`,
      [a.id, share.id, randomUUID()],
    );
  }
  assert.equal((await a.request(500)).status, 409);
  assert.equal((await a.request(-1)).status, 400);
  assert.equal((await a.request(700.1)).status, 400);
  const results = await Promise.all([a.request(950), a.request(950)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  assert.deepEqual((await b.read()).requests, []);
  const data = await a.read();
  assert.equal(data.requests.length, 1);
  assert.equal(data.requests[0].mb, 950);
  assert.equal(data.requests[0].decision, "PENDING");
  assert.deepEqual(data.counts, {
    designs: 1,
    traders: 1,
    active: 1,
    capacity: 500000000,
    used: 6000000,
  });
  assert.equal(data.week.designs, 1);
  assert.equal(data.week.events, 4);
  assert.equal(data.links.length, 1);
  assert.equal(data.gallery[0].shares, 5);
  assert.equal((await b.read()).gallery.length, 0);
  assert.equal((await reader.query("SELECT id FROM designs")).rowCount, 0);
  await db.query(
    `INSERT INTO designs ("designerId",code) SELECT $1,'A'||n FROM generate_series(1,12) n`,
    [a.id],
  );
  assert.equal((await a.read()).more, true);
  assert.equal((await a.read("?page=1")).gallery.length, 1);
  assert.equal((await a.read("?q=d001")).gallery.length, 1);
  console.log(
    "Dashboard privacy, week, link eligibility, storage, pagination and search passed",
  );
} finally {
  await db.query("DELETE FROM designers WHERE id=ANY($1::uuid[])", [ids]);
  await db.end();
  await reader.end();
}
