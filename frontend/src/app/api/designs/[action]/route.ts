import type { NextRequest } from "next/server";
async function proxy(
  req: NextRequest,
  { params }: { params: Promise<{ action: string }> },
) {
  const { action } = await params;
  const get = req.method === "GET";
  if (
    get
      ? !/^[a-f0-9-]{36}$/i.test(action)
      : !["upload", "rename", "delete"].includes(action)
  )
    return new Response(null, { status: 404 });
  const type = req.headers.get("content-type") || "";
  if (
    !get &&
    !type.startsWith(
      action === "upload" ? "multipart/form-data;" : "application/json",
    )
  )
    return new Response(null, { status: 415 });
  if (Number(req.headers.get("content-length")) > 26 * 1024 * 1024)
    return new Response(null, { status: 413 });
  const headers = new Headers({
    cookie: req.headers.get("cookie") || "",
    origin: req.headers.get("origin") || "",
  });
  if (type) headers.set("content-type", type);
  const options: RequestInit & { duplex: "half" } = {
    method: req.method,
    cache: "no-store",
    headers,
    body: req.body,
    duplex: "half",
  };
  const upstream = await fetch(
    (process.env.API_INTERNAL_URL || "http://127.0.0.1:3001") +
      "/api/designs/" +
      (get ? "original/" : "") +
      action,
    options,
  );
  return new Response(upstream.body, {
    status: upstream.status,
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "application/json",
    },
  });
}
export { proxy as GET, proxy as POST };
