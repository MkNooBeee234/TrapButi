import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { TOTP } from "otpauth";
const {
  ADMIN_DATABASE_URL,
  DATABASE_URL,
  APP_ORIGIN,
  ADMIN_EMAIL,
  ADMIN_TOTP_SECRET,
  TEST_PW,
  PORT,
} = process.env;
assert(
  process.env.NODE_ENV === "test" &&
    new URL(DATABASE_URL).pathname.endsWith("_test") &&
    new URL(ADMIN_DATABASE_URL).pathname === new URL(DATABASE_URL).pathname,
);
const db = new pg.Client({ connectionString: DATABASE_URL }),
  manager = new pg.Client({ connectionString: ADMIN_DATABASE_URL });
await db.connect();
await manager.connect();
const email = randomUUID() + "@example.invalid",
  fullName = "Test designer",
  whatsapp = "+919876543210";
let cookie = "";
async function call(path, data, expected = data ? 201 : 200) {
  const res = await fetch("http://127.0.0.1:" + PORT + "/api/admin/" + path, {
    method: data ? "POST" : "GET",
    headers: { cookie, origin: APP_ORIGIN, "content-type": "application/json" },
    body: data ? JSON.stringify(data) : undefined,
  });
  assert.equal(res.status, expected, path + " " + (data?.action || ""));
  if (res.headers.has("set-cookie"))
    cookie = res.headers.get("set-cookie").split(";")[0];
  return res.json();
}
try {
  for (const table of [
    "design_images",
    "traders",
    "shares",
    "weekly_reports",
    "shared_images",
    "tracking_records",
  ])
    assert.equal(
      (
        await manager.query(
          "SELECT has_table_privilege(current_user,$1,'SELECT') allowed",
          [table],
        )
      ).rows[0].allowed,
      false,
    );
  assert.equal(
    (
      await manager.query(
        "SELECT has_column_privilege(current_user,'designers','passwordHash','SELECT') allowed",
      )
    ).rows[0].allowed,
    false,
  );
  await call("accounts", null, 401);
  const credentials = {
    email: ADMIN_EMAIL,
    password: TEST_PW,
    code: new TOTP({ secret: ADMIN_TOTP_SECRET }).generate(),
  };
  await call("login", credentials);
  await call("login", credentials, 401);
  await call("manage", { action: "create", fullName, email, whatsapp });
  const created = (await call("accounts")).find((x) => x.email === email);
  assert.equal(created.status, "ACTIVE");
  assert(!("passwordHash" in created));
  const {
    rows: [{ id }],
  } = await db.query(
    'INSERT INTO designers ("fullName",email,whatsapp,"passwordHash") VALUES ($1,$2,$3,$4) RETURNING id',
    [fullName, "p" + email, whatsapp, "fixture"],
  );
  const act = (action, extra = {}, status = 201) =>
    call("manage", { id, action, ...extra }, status);
  await act("approve");
  await act("suspend");
  await act("delete");
  await act("restore");
  assert.equal(
    (await call("accounts")).find((x) => x.id === id).status,
    "SUSPENDED",
  );
  await act("reactivate");
  await act("quota", { mb: 700 });
  const {
    rows: [r],
  } = await db.query(
    'INSERT INTO storage_requests ("designerId","requestedLimit") VALUES ($1,900000000) RETURNING id',
    [id],
  );
  const review = (await call("accounts")).find((x) => x.id === id);
  assert.ok(Date.parse(review.createdAt));
  assert.ok(Date.parse(review.requests[0].createdAt));
  assert.equal(review.requests[0].mb, 900);
  await act("grant", { request: r.id });
  assert.equal(
    Number((await call("accounts")).find((x) => x.id === id).limitBytes),
    900000000,
  );
  const newRequest = async () =>
    (
      await db.query(
        'INSERT INTO storage_requests ("designerId","requestedLimit") VALUES ($1,1200000000) RETURNING id',
        [id],
      )
    ).rows[0].id;
  const decision = async (request) =>
    (
      await db.query("SELECT decision FROM storage_requests WHERE id=$1", [
        request,
      ])
    ).rows[0].decision;
  const declined = await newRequest();
  await act("decline", { request: declined });
  assert.equal(await decision(declined), "REJECTED");
  assert.equal(
    Number((await call("accounts")).find((x) => x.id === id).limitBytes),
    900000000,
  );
  const manual = await newRequest();
  await act("quota", { mb: 1100 });
  assert.equal(await decision(manual), "PENDING");
  await act("quota", { mb: 1300 });
  assert.equal(await decision(manual), "APPROVED");
  await act("delete");
  await db.query(
    `UPDATE designers SET "deletedAt"=now()-interval '721 hours',"purgeAt"=now()-interval '1 hour' WHERE id=$1`,
    [id],
  );
  await act("restore", {}, 409);
  await call("logout", {});
  await call("accounts", null, 401);
  console.log("Admin integration passed");
} finally {
  await db.query("DELETE FROM designers WHERE email IN ($1,$2)", [
    email,
    "p" + email,
  ]);
  await db.end();
  await manager.end();
}
