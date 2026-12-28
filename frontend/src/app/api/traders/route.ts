import type { NextRequest } from "next/server";
async function proxy(req: NextRequest) {
  const query = req.nextUrl.searchParams;
  const id = query.get("id") || "";
  if (req.method === "PATCH" && !/^[a-f0-9-]{36}$/i.test(id))
    return new Response(null, { status: 400 });
  const url = new URL(
    "/api/traders" + (req.method === "PATCH" ? "/" + id : ""),
    process.env.API_INTERNAL_URL || "http://127.0.0.1:3001",
  );
  const headers = new Headers({
    cookie: req.headers.get("cookie") || "",
    origin: req.headers.get("origin") || "",
  });
  if (req.method === "GET") {
    for (const key of ["archived", "page", "q"])
      if (query.has(key)) url.searchParams.set(key, query.get(key)!);
  } else {
    if (!req.headers.get("content-type")?.startsWith("application/json"))
      return new Response(null, { status: 415 });
    headers.set("content-type", "application/json");
  }
  const result = await fetch(url, {
    method: req.method,
    headers,
    cache: "no-store",
    body: req.method === "GET" ? undefined : await req.text(),
  });
  return new Response(result.body, {
    status: result.status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "private, no-store",
    },
  });
}
export { proxy as GET, proxy as POST, proxy as PATCH };
