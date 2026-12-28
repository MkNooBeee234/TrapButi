import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import pg from "pg";
const { DATABASE_URL, TEST_MAIL_DIR, APP_ORIGIN } = process.env;
assert(
  new URL(DATABASE_URL).pathname.endsWith("_test") &&
    TEST_MAIL_DIR &&
    process.env.NODE_ENV === "test",
);
assert(["localhost", "127.0.0.1"].includes(new URL(APP_ORIGIN).hostname));
const db = new pg.Client({ connectionString: DATABASE_URL });
await db.connect();
const id = randomUUID(),
  email = id + "@example.invalid",
  guest = "invite-" + email;
const password = randomUUID(),
  account = {
    email,
    fullName: "Test Designer",
    whatsapp: "+919999999999",
    password,
    confirm: password,
  };
let cookie = "";
async function call(path, data, status = 201) {
  const response = await fetch(APP_ORIGIN + "/api/auth/" + path, {
    headers: { "Content-Type": "application/json", Origin: APP_ORIGIN, cookie },
    method: data ? "POST" : "GET",
    body: data ? JSON.stringify(data) : undefined,
  });
  const result = await response.json();
  assert.equal(response.status, status, path + " " + response.status);
  if (response.headers.has("set-cookie"))
    cookie = response.headers.get("set-cookie").split(";")[0];
  return result;
}
async function mail(address) {
  for (const file of await readdir(TEST_MAIL_DIR)) {
    const item = JSON.parse(await readFile(TEST_MAIL_DIR + "/" + file));
    if (item.recipient === address) return item.text;
  }
  throw Error("No test mail");
}
try {
  await call("me", null, 401);
  await call("register", account);
  assert((await call("login", account)).pending);
  await call("me", null, 401);
  await db.query("update designers set status='ACTIVE' where email=$1", [
    email,
  ]);
  await call("login", account);
  assert.equal((await call("me", null, 200)).email, email);
  await call("invite", { email: guest });
  const invite = (await mail(guest)).split("#invite=")[1];
  await call("register", { ...account, email: guest, invite });
  assert((await call("login", { ...account, email: guest })).pending);
  await call("forgot", { email });
  const code = (await mail(email)).match(/\d{6}/)[0];
  const reset = { email, code, password: id, confirm: id };
  await call("reset", reset);
  await call("me", null, 401);
  await call("login", reset);
  await call("profile", { fullName: "Kiran", whatsapp: "invalid" }, 400);
  await call("profile", {
    fullName: "Kiran",
    company: "काशी",
    whatsapp: "9876543210",
    email: guest,
  });
  await call("preferences", { language: "HI", theme: "DARK" });
  const saved = await call("me", null, 200);
  assert.equal(saved.email, email);
  assert.equal(saved.fullName, "Kiran");
  assert.equal(saved.company, "काशी");
  assert.equal(saved.whatsapp, "+919876543210");
  assert.deepEqual(saved.designerPreference, { language: "HI", theme: "DARK" });
  const next = randomUUID();
  const change = { current: id, password: next, confirm: next };
  await call("password", { ...change, current: "wrong" }, 403);
  await call("password", { ...change, confirm: "mismatch" }, 400);
  await call("password", change);
  assert.equal(
    (
      await db.query(
        `SELECT count(*)::int n FROM sessions s JOIN designers d ON d.id=s."designerId" WHERE d.email=$1 AND s."revokedAt" IS NULL`,
        [email],
      )
    ).rows[0].n,
    0,
  );
  await call("me", null, 401);
  await call("login", { email, password: next });
  await call("logout", {});
  await call("me", null, 401);
  console.log("Auth integration passed");
} finally {
  await db.query("delete from designers where email in ($1,$2)", [
    email,
    guest,
  ]);
  await db.end();
}
