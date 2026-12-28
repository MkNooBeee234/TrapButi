import { NextRequest } from "next/server";
async function proxy(
  req: NextRequest,
  { params }: { params: Promise<{ action: string }> },
) {
  const { action } = await params;
  if (
    !(
      req.method === "GET"
        ? ["me"]
        : [
            "register",
            "login",
            "logout",
            "invite",
            "forgot",
            "reset",
            "profile",
            "preferences",
            "password",
          ]
    ).includes(action)
  )
    return new Response(null, { status: 404 });
  const headers = new Headers({
    cookie: req.headers.get("cookie") || "",
    origin: req.headers.get("origin") || "",
  });
  if (req.method === "POST") {
    if (!req.headers.get("content-type")?.startsWith("application/json"))
      return new Response(null, { status: 415 });
    headers.set("content-type", "application/json");
  }
  const upstream = await fetch(
    (process.env.API_INTERNAL_URL || "http://127.0.0.1:3001") +
      "/api/auth/" +
      action,
    {
      method: req.method,
      headers,
      cache: "no-store",
      body: req.method === "POST" ? await req.text() : undefined,
    },
  );
  const out = new Headers({
    "Cache-Control": "private, no-store",
    "Content-Type": "application/json",
  });
  const session = upstream.headers.get("set-cookie");
  if (session) out.set("set-cookie", session);
  return new Response(upstream.body, { status: upstream.status, headers: out });
}
export { proxy as GET, proxy as POST };
