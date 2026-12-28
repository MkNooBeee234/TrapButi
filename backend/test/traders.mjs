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
async function call(
  user,
  path = "",
  body,
  expected = body ? (path ? 200 : 201) : 200,
) {
  const res = await fetch(base + "traders" + path, {
    method: body ? (path ? "PATCH" : "POST") : "GET",
    headers: {
      cookie: user.cookie,
      origin: APP_ORIGIN,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
  assert.equal(res.status, expected, path + " returned " + res.status);
  return res.json();
}
try {
  const a = await fixture("One"),
    b = await fixture("Two");
  const contact = { number: "98765 43210", shopName: "Kashi Silks" };
  assert.equal((await fetch(base + "traders")).status, 401);
  const row = await call(a, "", contact);
  assert.equal(row.number, "+919876543210");
  await call(a, "", { ...contact, number: "+91-9876543210" }, 409);
  await call(a, "", { ...contact, number: "1234" }, 400);
  assert.equal((await call(b)).total, 0);
  await call(b, "", contact);
  const path = "/" + row.id;
  await call(b, path, { action: "archive" }, 404);
  await call(
    b,
    path,
    { action: "edit", number: "9000000000", shopName: "Different" },
    404,
  );
  const {
    rows: [design],
  } = await db.query(
    "INSERT INTO designs (\"designerId\",code) VALUES ($1,'D001') RETURNING id",
    [a.id],
  );
  const {
    rows: [share],
  } = await db.query(
    `INSERT INTO shares ("designerId","designId","traderId",method,"designCode","traderNumber","shopName") VALUES ($1,$2,$3,'PNG','D001',$4,$5) RETURNING id`,
    [a.id, design.id, row.id, row.number, row.shopName],
  );
  await db.query(
    'INSERT INTO tracking_records ("designerId","shareId") VALUES ($1,$2)',
    [a.id, share.id],
  );
  await call(a, path, {
    action: "edit",
    number: "९०००००००००",
    shopName: "Awadh Silks",
  });
  assert.equal((await call(a, "?q=awADh")).total, 1);
  assert.equal((await call(a, "?q=90000")).total, 1);
  await call(a, path, { action: "archive" });
  assert.equal((await a.read()).counts.traders, 0);
  assert.equal((await call(a)).total, 0);
  assert.equal((await call(a, "?archived=true")).items[0].id, row.id);
  await call(a, "", { number: "9000000000", shopName: "Duplicate" }, 409);
  await call(b, path, { action: "restore" }, 404);
  await call(a, path, { action: "restore" });
  assert.equal((await a.read()).counts.traders, 1);
  const {
    rows: [saved],
  } = await db.query(
    'SELECT s."shopName",s."traderNumber" FROM shares s JOIN tracking_records t ON t."shareId"=s.id WHERE s.id=$1',
    [share.id],
  );
  assert.equal(saved.shopName, contact.shopName);
  assert.equal(saved.traderNumber, row.number);
  await db.query(
    `INSERT INTO traders ("designerId",number,"shopName") SELECT $1,'+9191000000'||n,'Shop '||n FROM generate_series(10,29) n`,
    [a.id],
  );
  assert.equal((await call(a, "?page=1")).items.length, 1);
  console.log(
    "Trader lifecycle, isolation, dashboard, history and paging passed",
  );
} finally {
  await db.query("DELETE FROM designers WHERE id=ANY($1::uuid[])", [ids]);
  await db.end();
  await reader.end();
}
