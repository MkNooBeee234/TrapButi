import assert from "node:assert/strict";
import pg from "pg";
import sharp from "sharp";
import { randomUUID } from "node:crypto";
import {
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { AuthStore, token, digest, cookieName } from "../dist/auth/core.js";
import { storageClient, bucket } from "../dist/storage/r2.js";
import { MarkingService } from "../dist/steganography/marking.service.js";
const { DATABASE_URL, MARKING_DATABASE_URL, AUTH_DATABASE_URL, TEST_S3_PORT } =
  process.env;
assert(
  process.env.NODE_ENV === "test" &&
    process.env.R2_ACCOUNT_ID === "test" &&
    /^\d+$/.test(TEST_S3_PORT) &&
    bucket === "private",
);
for (const url of [DATABASE_URL, MARKING_DATABASE_URL, AUTH_DATABASE_URL])
  assert(new URL(url).pathname.endsWith("_test"));
const db = new pg.Client({ connectionString: DATABASE_URL });
await db.connect();
const auth = new AuthStore(),
  service = new MarkingService(auth),
  storage = storageClient();
const users = [],
  keys = [];
const one = async (sql, args) => (await db.query(sql, args)).rows[0];
async function fixture() {
  const { id } = await one(
    `INSERT INTO designers ("fullName",email,whatsapp,"passwordHash",status) VALUES ('Test',$1,'+919000000000','fixture','ACTIVE') RETURNING id`,
    [randomUUID() + "@example.invalid"],
  );
  users.push(id);
  const secret = token();
  await one(
    `INSERT INTO sessions ("designerId","tokenHash","expiresAt") VALUES ($1,$2,now()+interval '1 hour')`,
    [id, digest(secret)],
  );
  const trader = await one(
    `INSERT INTO traders ("designerId",number,"shopName") VALUES ($1,'+919000000001','Awadh') RETURNING id`,
    [id],
  );
  return { id, cookie: cookieName + "=" + secret, traderId: trader.id };
}
async function read(key) {
  const response = await storage.send(
    new GetObjectCommand({ Bucket: bucket, Key: key }),
  );
  return Buffer.from(await response.Body.transformToByteArray());
}
try {
  const a = await fixture(),
    b = await fixture();
  const { id: designId } = await one(
    `INSERT INTO designs ("designerId",code) VALUES ($1,'D001') RETURNING id`,
    [a.id],
  );
  const key = a.id + "/designs/" + designId + "/original";
  keys.push(key);
  const original = await sharp({
    create: { width: 100, height: 60, channels: 3, background: "#5c1d24" },
  })
    .jpeg()
    .toBuffer();
  await storage.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: original,
      ContentType: "image/jpeg",
    }),
  );
  await one(
    `INSERT INTO design_images ("designerId","designId","objectKey","thumbnailKey",bytes,"mimeType") VALUES ($1,$2,$3,$4,$5,'image/jpeg')`,
    [a.id, designId, key, key + "-thumb", original.length],
  );
  const base = "http://127.0.0.1:" + process.env.PORT + "/api/sharing/";
  async function call(path, cookie, body) {
    return fetch(base + path, {
      method: body ? "POST" : "GET",
      headers: {
        cookie,
        origin: process.env.APP_ORIGIN,
        "content-type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  }
  const contact = await one(
    `INSERT INTO traders ("designerId",number,"shopName") VALUES ($1,'+919000000002','Kashi') RETURNING id`,
    [a.id],
  );
  const req = { designId, traderId: a.traderId, method: "PNG" };
  const create = async (data, expected = 201) => {
    const res = await call("create", a.cookie, data);
    assert.equal(res.status, expected);
    const item = await res.json();
    if (item.shareId) keys.push(a.id + "/shares/" + item.shareId + ".png");
    return item;
  };
  assert.equal((await call("create", "", req)).status, 401);
  const png = await create(req);
  const download = "download/" + png.shareId;
  assert.equal((await call(download, b.cookie)).status, 404);
  const image = await call(download, a.cookie);
  assert.equal(image.headers.get("content-type"), "image/png");
  const bytes = Buffer.from(await image.arrayBuffer());
  assert.equal((await service.matchCopy(a.cookie, bytes)).shareId, png.shareId);
  const trace = (cookie, body) =>
    fetch(base + "trace", {
      method: "POST",
      headers: {
        cookie,
        origin: process.env.APP_ORIGIN,
        "content-type": "image/png",
      },
      body,
    });
  assert.equal((await trace("", bytes)).status, 401);
  assert.equal((await trace(a.cookie, original)).status, 400);
  assert.deepEqual(await (await trace(b.cookie, bytes)).json(), {
    match: null,
  });
  const traced = (await (await trace(a.cookie, bytes)).json()).match;
  assert.equal(traced.shareId, png.shareId);
  assert.equal(traced.shopName, "Awadh");
  assert.ok(traced.trackingId);
  const warn = await create(req, 409);
  assert.equal(warn.previous.id, png.shareId);
  const password = randomUUID();
  const privateRequest = {
    designId,
    traderId: contact.id,
    method: "LINK",
    password,
  };
  const link = await create(privateRequest);
  const redeem = (url, pw = password) =>
    call("redeem", "", { token: url.split("/").pop(), password: pw });
  assert.equal((await redeem(link.url, "incorrect")).status, 404);
  const attempts = await Promise.all(
    Array.from({ length: 5 }, () => redeem(link.url)),
  );
  assert.deepEqual(
    attempts.map((r) => r.status).sort(),
    [201, 201, 201, 404, 404],
  );
  const file = Buffer.from(await attempts.find((r) => r.ok).arrayBuffer());
  assert.equal((await service.matchCopy(a.cookie, file)).shareId, link.shareId);
  assert.equal(
    (await (await trace(a.cookie, file)).json()).match.shareId,
    link.shareId,
  );
  assert(!file.equals(bytes));
  const record = await one('SELECT * FROM share_links WHERE "shareId"=$1', [
    link.shareId,
  ]);
  assert.equal(record.downloads, 3);
  assert.equal(record.expiresAt - record.createdAt, 86400000);
  assert.equal(
    (
      await one(
        'SELECT count(*)::int AS n FROM download_logs WHERE "linkId"=$1',
        [record.id],
      )
    ).n,
    3,
  );
  assert.equal((await call("download/" + link.shareId, a.cookie)).status, 404);
  const again = await create({
    ...privateRequest,
    confirmedShareId: link.shareId,
  });
  await db.query(
    `UPDATE share_links SET "createdAt"=now()-interval '25 hours',"expiresAt"=now()-interval '1 hour' WHERE "shareId"=$1`,
    [again.shareId],
  );
  assert.equal((await redeem(again.url)).status, 404);
  const history = await (await call("history", a.cookie)).json();
  assert.equal(history.items.length, 3);
  assert.equal(history.items[0].state, "expired");
  assert.equal(history.items[1].state, "used");
  assert.equal(
    (await (await call("history", b.cookie)).json()).items.length,
    0,
  );
  console.log("Sharing integration passed");
} finally {
  for (const key of keys)
    await storage.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  const abandoned = await db.query(
    "DELETE FROM image_cleanup WHERE split_part(original,'/',1)=ANY($1::text[]) RETURNING original",
    [users],
  );
  for (const row of abandoned.rows)
    await storage.send(
      new DeleteObjectCommand({ Bucket: bucket, Key: row.original }),
    );
  await db.query("DELETE FROM designers WHERE id=ANY($1::uuid[])", [users]);
  await db.end();
  await service.onModuleDestroy();
  await auth.onModuleDestroy();
  storage.destroy();
}
