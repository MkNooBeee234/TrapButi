import assert from "node:assert/strict";
const { APP_ORIGIN, API_INTERNAL_URL, NODE_ENV } = process.env;
assert.equal(NODE_ENV, "test");
for (const url of [
  APP_ORIGIN + "/login",
  APP_ORIGIN + "/dashboard",
  API_INTERNAL_URL + "/api/health",
]) {
  assert.equal(new URL(url).hostname, "127.0.0.1");
  const r = await fetch(url);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("x-content-type-options"), "nosniff");
  assert.equal(r.headers.get("x-frame-options"), "DENY");
  assert.equal(r.headers.get("referrer-policy"), "no-referrer");
  if (url.startsWith(APP_ORIGIN))
    assert.match(
      r.headers.get("content-security-policy"),
      /frame-ancestors 'none'/,
    );
  await r.text();
}
console.log("Response headers passed");
// Small warm-cache baseline for the built standalone server, without browser rendering.
const timings = [];
for (let i = 0; i < 20; i++) {
  const start = performance.now();
  const response = await fetch(APP_ORIGIN + "/login");
  assert.equal(response.status, 200);
  await response.arrayBuffer();
  timings.push(performance.now() - start);
}
timings.sort((a, b) => a - b);
console.log(
  "Login HTML, 20 sequential local reads, median",
  ((timings[9] + timings[10]) / 2).toFixed(1),
  "ms, p95",
  timings[18].toFixed(1),
  "ms",
);
