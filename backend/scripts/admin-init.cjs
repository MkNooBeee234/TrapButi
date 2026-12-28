// Run from backend with the password on standard input, never as a command argument.
const { writeFileSync, readFileSync } = require("node:fs");
const { Secret } = require("otpauth");
const { hash, emailOf } = require("../dist/auth/core");
async function main() {
  const email = emailOf(process.argv[2]);
  if (!/^[a-z0-9_.+-]+@[a-z0-9.-]+$/.test(email))
    throw Error("Use a standard email address");
  const password = readFileSync(0, "utf8").replace(/\r?\n$/, "");
  if (password.length < 12 || password.length > 128 || /[\r\n]/.test(password))
    throw Error("Use a 12 to 128 character password");
  const values = [
    "ADMIN_EMAIL=" + email,
    "ADMIN_PASSWORD_HASH=" + (await hash(password)),
    "ADMIN_TOTP_SECRET=" + new Secret({ size: 20 }).base32,
  ];
  writeFileSync(".env.admin", values.join("\n") + "\n", {
    mode: 0o600,
    flag: "wx",
  });
  console.log(
    "Created backend/.env.admin. Enroll its time-based key privately before signing in.",
  );
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
