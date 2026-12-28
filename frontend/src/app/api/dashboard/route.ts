import type { NextRequest } from "next/server";
export async function GET(req: NextRequest) {
  const url = new URL(
    "/api/dashboard",
    process.env.API_INTERNAL_URL || "http://127.0.0.1:3001",
  );
  for (const key of ["q", "page"])
    url.searchParams.set(key, req.nextUrl.searchParams.get(key) || "");
  const response = await fetch(url, {
    cache: "no-store",
    headers: { cookie: req.headers.get("cookie") || "" },
  });
  return new Response(response.body, {
    status: response.status,
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "application/json",
    },
  });
}

export async function POST(req: NextRequest) {
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 415 });
  const url = new URL(
    "/api/dashboard/storage",
    process.env.API_INTERNAL_URL || "http://127.0.0.1:3001",
  );
  const res = await fetch(url, {
    method: "POST",
    cache: "no-store",
    headers: {
      cookie: req.headers.get("cookie") || "",
      origin: req.headers.get("origin") || "",
      "Content-Type": "application/json",
    },
    body: await req.text(),
  });
  return new Response(res.body, {
    status: res.status,
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "application/json",
    },
  });
}
