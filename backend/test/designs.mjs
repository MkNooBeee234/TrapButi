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
    cookie,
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
import sharp from "sharp";
assert(process.env.TEST_S3_PORT && process.env.R2_ACCOUNT_ID === "test");
const bytes = await sharp({
  create: { width: 270, height: 420, channels: 3, background: "#5c1d24" },
})
  .jpeg()
  .toBuffer();
async function call(user, action, fields, expected = 201) {
  const headers = { cookie: user.cookie, origin: APP_ORIGIN };
  let body;
  if (Buffer.isBuffer(fields)) {
    body = new FormData();
    body.append(
      "photo",
      new Blob([fields], { type: "image/jpeg" }),
      "test.jpg",
    );
  } else if (fields) {
    body = JSON.stringify(fields);
    headers["Content-Type"] = "application/json";
  }
  const response = await fetch(base + "designs/" + action, {
    headers,
    method: fields ? "POST" : "GET",
    body,
  });
  assert.equal(response.status, expected, action + " " + response.status);
  return response.json();
}
try {
  const a = await fixture("One"),
    b = await fixture("Two");
  await call(a, "upload", Buffer.from("not an image"), 400);
  const item = await call(a, "upload", bytes);
  assert.equal(item.code, "D001");
  const { uuid } = item;
  const original = await call(a, "original/" + uuid, null, 200);
  const saved = Buffer.from(await (await fetch(original.url)).arrayBuffer());
  assert(saved.equals(bytes));
  const data = await a.read();
  assert.equal(data.counts.used, bytes.length);
  const thumb = await sharp(
    Buffer.from(await (await fetch(data.gallery[0].src)).arrayBuffer()),
  ).metadata();
  assert.deepEqual(
    [thumb.width, thumb.height, thumb.format],
    [640, 480, "webp"],
  );
  await call(b, "rename", { uuid, code: "OTHER" }, 404);
  await call(b, "delete", { uuid }, 404);
  await call(b, "original/" + uuid, null, 404);
  const {
    rows: [{ id: trader }],
  } = await db.query(
    `INSERT INTO traders ("designerId",number,"shopName") VALUES ($1,'+919999999999','Store') RETURNING id`,
    [a.id],
  );
  const {
    rows: [{ id: share }],
  } = await db.query(
    `INSERT INTO shares ("designerId","designId","traderId",method,"designCode","traderNumber","shopName") VALUES ($1,$2,$3,'PNG','D001','+919999999999','Store') RETURNING id`,
    [a.id, uuid, trader],
  );
  await db.query(
    'INSERT INTO tracking_records ("designerId","shareId") VALUES ($1,$2)',
    [a.id, share],
  );
  await call(a, "rename", { uuid, code: "d002" });
  const other = await Promise.all([
    call(a, "upload", bytes),
    call(a, "upload", bytes),
  ]);
  assert.deepEqual(other.map((x) => x.code).sort(), ["D003", "D004"]);
  await call(a, "rename", { uuid, code: "D003" }, 409);
  await db.query(
    'UPDATE storage_usage SET "limitBytes"=$1 WHERE "designerId"=$2',
    [bytes.length * 3, a.id],
  );
  await call(a, "upload", bytes, 409);
  for (const design of [item, ...other]) {
    const result = await call(a, "delete", { uuid: design.uuid });
    assert(!result.cleanupPending);
  }
  assert.equal((await a.read()).counts.used, 0);
  assert.equal((await fetch(original.url)).status, 404);
  assert.equal(
    (
      await db.query('SELECT 1 FROM tracking_records WHERE "shareId"=$1', [
        share,
      ])
    ).rowCount,
    1,
  );
  assert.equal(
    (await db.query('SELECT "designCode" FROM shares WHERE id=$1', [share]))
      .rows[0].designCode,
    "D001",
  );
  console.log(
    "Image lifecycle, concurrent numbering, quota and privacy checks passed",
  );
} finally {
  await db.query("DELETE FROM designers WHERE id=ANY($1::uuid[])", [ids]);
  await db.end();
  await reader.end();
}
