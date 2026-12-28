import type { NextRequest } from "next/server";
export async function GET(req: NextRequest) {
  const url = new URL(
    "/api/reports",
    process.env.API_INTERNAL_URL || "http://127.0.0.1:3001",
  );
  for (const key of ["week", "pdf"])
    url.searchParams.set(key, req.nextUrl.searchParams.get(key) || "");
  const response = await fetch(url, {
    cache: "no-store",
    headers: { cookie: req.headers.get("cookie") || "" },
  });
  return new Response(response.body, {
    status: response.status,
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type":
        response.headers.get("content-type") || "application/json",
      ...(response.headers.has("content-disposition")
        ? {
            "Content-Disposition": response.headers.get("content-disposition")!,
          }
        : {}),
    },
  });
}
