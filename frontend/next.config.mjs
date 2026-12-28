const headers = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "no-referrer" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  {
    key: "Content-Security-Policy",
    value:
      "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'",
  },
];
const api = process.env.NEXT_PUBLIC_API_ORIGIN;
if (process.env.VERCEL === "1" && !api)
  throw Error("Set NEXT_PUBLIC_API_ORIGIN to the production API origin");
if (
  api &&
  (new URL(api).origin !== api ||
    (!api.startsWith("https://") && !/^http:\/\/127\.0\.0\.1:\d+$/.test(api)))
)
  throw Error("Expected an HTTPS API origin without a trailing slash");
export default {
  devIndicators: false,
  ...(process.env.VERCEL === "1" ? {} : { output: "standalone" }),
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers }];
  },
};
