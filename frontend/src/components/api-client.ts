// A separate same-site API origin keeps large image transfers out of Vercel Functions.
const base = process.env.NEXT_PUBLIC_API_ORIGIN || "";
export function endpoint(path: string, method = "GET") {
  if (!base) return path;
  if (!path.startsWith("/api/")) throw Error("Expected an API path");
  const url = new URL(path, base);
  const id = url.searchParams.get("id");
  if (url.pathname === "/api/dashboard" && method === "POST")
    url.pathname += "/storage";
  if (url.pathname.startsWith("/api/designs/") && method === "GET")
    url.pathname = url.pathname.replace(
      "/api/designs/",
      "/api/designs/original/",
    );
  if (
    (url.pathname === "/api/traders" && method === "PATCH") ||
    url.pathname === "/api/sharing/download"
  ) {
    if (!id || !/^[a-f0-9-]{36}$/i.test(id)) throw Error("Invalid record ID");
    url.pathname += "/" + id;
    url.searchParams.delete("id");
  }
  return url.href;
}
export function apiFetch(path: string, options: RequestInit = {}) {
  return fetch(endpoint(path, options.method), {
    credentials: "include",
    ...options,
  });
}
