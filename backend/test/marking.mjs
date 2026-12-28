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
  const req = { designId, traderId: a.traderId, method: "PNG" };
  await assert.rejects(service.createCopy("", req), (e) => e.status === 401);
  await assert.rejects(
    service.createCopy(a.cookie, { ...req, traderId: b.traderId }),
    (e) => e.status === 404,
  );
  await assert.rejects(
    service.createCopy(b.cookie, { ...req, traderId: b.traderId }),
    (e) => e.status === 404,
  );
  const first = await service.createCopy(a.cookie, req);
  await assert.rejects(
    service.createCopy(a.cookie, req),
    (e) => e.response.previous.id === first.shareId,
  );
  const race = await Promise.allSettled(
    [1, 2].map(() =>
      service.createCopy(a.cookie, { ...req, confirmedShareId: first.shareId }),
    ),
  );
  const success = race.filter((result) => result.status === "fulfilled");
  assert.equal(success.length, 1);
  const second = success[0].value;
  assert.equal(
    race.find((r) => r.status === "rejected").reason.response.previous.id,
    second.shareId,
  );
  assert.notEqual(first.trackingId, second.trackingId);
  const copies = [];
  for (const entry of [first, second]) {
    const row = await one(
      'SELECT "objectKey" FROM shared_images WHERE "shareId"=$1',
      [entry.shareId],
    );
    keys.push(row.objectKey);
    const png = await read(row.objectKey);
    copies.push(png);
    assert.equal(png.length, entry.bytes);
    assert.equal(
      (await service.matchCopy(a.cookie, png)).shareId,
      entry.shareId,
    );
    assert.equal(await service.matchCopy(b.cookie, png), null);
  }
  assert(!copies[0].equals(copies[1]));
  assert((await read(key)).equals(original));
  const usage = await one(
    'UPDATE storage_usage SET "limitBytes"="originalBytes"+"sharedBytes"+1 WHERE "designerId"=$1 RETURNING *',
    [a.id],
  );
  assert.equal(Number(usage.sharedBytes), first.bytes + second.bytes);
  await assert.rejects(
    service.createCopy(a.cookie, { ...req, confirmedShareId: second.shareId }),
    (e) => e.message === "quota",
  );
  assert.equal(
    (
      await one('SELECT count(*)::int n FROM shares WHERE "designerId"=$1', [
        a.id,
      ])
    ).n,
    2,
  );
  await one('UPDATE traders SET "archivedAt"=now(),"shopName"=$1 WHERE id=$2', [
    "Renamed",
    a.traderId,
  ]);
  await one('DELETE FROM design_images WHERE "designId"=$1', [designId]);
  await one('UPDATE designs SET "deletedAt"=now(),code=$1 WHERE id=$2', [
    "D002",
    designId,
  ]);
  const match = await service.matchCopy(a.cookie, copies[0]);
  assert.equal(match.shopName, "Awadh");
  assert.equal(match.designCode, "D001");
  console.log(
    "Passed scoped matching, unique copies, quota, historical references and original preservation",
  );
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
