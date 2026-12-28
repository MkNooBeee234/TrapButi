import type { NextRequest } from "next/server";
async function proxy(
  req: NextRequest,
  { params }: { params: Promise<{ action: string }> },
) {
  const { action } = await params;
  const get = req.method === "GET";
  if (
    !(get ? ["history", "download"] : ["create", "redeem", "trace"]).includes(
      action,
    )
  )
    return new Response(null, { status: 404 });
  const query = req.nextUrl.searchParams;
  const url = new URL(
    "/api/sharing/" + action,
    process.env.API_INTERNAL_URL || "http://127.0.0.1:3001",
  );
  if (action === "download") {
    const id = query.get("id") || "";
    if (!/^[a-f0-9-]{36}$/i.test(id))
      return new Response(null, { status: 400 });
    url.pathname += "/" + id;
  }
  if (action === "history")
    url.searchParams.set("page", query.get("page") || "0");
  const trace = action === "trace";
  if (trace && req.headers.get("content-type") !== "image/png")
    return new Response(null, { status: 415 });
  if (
    !trace &&
    !get &&
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return new Response(null, { status: 415 });
  const response = await fetch(url, {
    method: req.method,
    cache: "no-store",
    headers: {
      cookie: action === "redeem" ? "" : req.headers.get("cookie") || "",
      origin: req.headers.get("origin") || "",
      "Content-Type": trace ? "image/png" : "application/json",
    },
    body: get ? undefined : trace ? req.body : await req.text(),
    ...(trace ? { duplex: "half" } : {}),
  });
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  });
  for (const name of ["content-type", "content-disposition"]) {
    const val = response.headers.get(name);
    if (val) headers.set(name, val);
  }
  return new Response(response.body, { status: response.status, headers });
}
export { proxy as GET, proxy as POST };
