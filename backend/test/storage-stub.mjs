import http from "node:http";
if (process.env.NODE_ENV !== "test" || process.env.R2_ACCOUNT_ID !== "test")
  throw Error("Test only");
const objects = new Map();
http
  .createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const key = url.pathname;
    if (
      !key.startsWith("/private/") ||
      (!req.headers.authorization && !url.searchParams.has("X-Amz-Signature"))
    ) {
      res.writeHead(403).end();
      return;
    }
    if (req.method === "PUT") {
      const parts = [];
      for await (const part of req) parts.push(part);
      objects.set(key, {
        body: Buffer.concat(parts),
        type: req.headers["content-type"],
      });
      res.writeHead(200).end();
    } else if (req.method === "DELETE") {
      objects.delete(key);
      res.writeHead(204).end();
    } else if (req.method === "GET" && objects.has(key)) {
      const item = objects.get(key);
      res.writeHead(200, { "Content-Type": item.type }).end(item.body);
    } else res.writeHead(404).end();
  })
  .listen(Number(process.env.TEST_S3_PORT), "127.0.0.1");
