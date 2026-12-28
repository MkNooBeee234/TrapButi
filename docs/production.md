# TrapButi · Vercel deployment guide

This package is ready for configuration. No website, domain, paid service or external account was created. The examples below use reserved names. Substitute a domain you control.

| Component | Target | Configuration |
|---|---|---|
| Responsive Next.js website | Vercel | app.example.com |
| NestJS API, image processing and Monday reports | Always-on Linux Docker host | api.example.com |
| PostgreSQL 17 | Persistent volume on that host | No public database port |
| Caddy | API host | Automatic TLS on ports 80 and 443 |
| Private images | Cloudflare R2 | Private bucket and restricted access key |
| Transactional email | Resend | Verified sender |

Use sibling subdomains under the same registered domain. Browser session cookies are host-only on the API with Secure and SameSite=Lax. Unrelated preview and API domains can prevent sign-in. Browser uploads, protected downloads and PDF requests go directly to the API to avoid Vercel Function body limits. Vercel alone does not run this complete stack.

## 1. Prepare the API host

Choose a Linux host with sufficient memory for large images and space for Docker build layers, database growth and backups. Install Docker Engine with Compose v2.30 or newer, Python 3, Node.js 24 and npm. Copy the full project there. Work from its root in Bash. Point the API DNS record directly to this host and allow inbound TCP 80 and 443. Caddy is the only trusted proxy in this configuration. Keep database and API container ports private.

For a new installation run the following once.

```bash
python3 deploy/production.py init
```

This creates .env.production with random database credentials and refuses to overwrite it. Keep the generated passwords. Fill in the empty fields privately.

| Variable | Value |
|---|---|
| APP_ORIGIN | https://app.example.com |
| API_ORIGIN | https://api.example.com |
| R2_ACCOUNT_ID | Cloudflare account ID |
| R2_BUCKET | Private bucket name |
| R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY | Bucket-scoped credentials with object read, write and delete access |
| RESEND_API_KEY | Resend sending key |
| MAIL_FROM | Verified sender address |

Use exact origins without trailing slashes. Keep .env.production and backend/.env.admin outside Git and Vercel. Do not use development secrets. Provision the administrator privately on the API host.

```bash
(
  cd backend
  npm ci && npm run db:generate && npm run build || exit 1
  read -rp 'Administrator email ' email
  read -rsp 'Administrator password ' password
  printf '\n'
  printf '%s' "$password" | node scripts/admin-init.cjs "$email"
)
chmod 600 .env.production backend/.env.admin
```

Use a unique 12–128 character password. Privately enroll the generated ADMIN_TOTP_SECRET in an authenticator and store recovery information securely. The administrator file contains a password hash and authenticator secret. Do not upload it to the frontend.

## 2. Start the API

```bash
python3 deploy/production.py check
python3 deploy/production.py install
curl -fsS https://api.example.com/api/health
```

The check validates configuration, not provider access. Install builds the API and migration images, starts a separate production database, applies Prisma migrations, creates restricted roles and starts the API and Caddy. Run install only for a new database. After successful role creation use update for subsequent releases. The health endpoint confirms the server responds. Verify the data workflows below separately.

## 3. Deploy the Vercel project

1. Import the repository in Vercel. Set Root Directory to **frontend**, framework to Next.js and Node.js to 24.x. If using the frontend-only archive, extract it and use its top-level directory.
2. Set NEXT_PUBLIC_API_ORIGIN to https://api.example.com in Production. This public URL is the only application setting needed by the frontend. The deployment build expects it. Do not set API_INTERNAL_URL to a public host.
3. Add app.example.com in the Vercel project Domains settings. Apply the DNS record Vercel provides and wait for HTTPS. Deploy or redeploy after changing any build-time variable.
4. Use the custom app domain to sign in. For preview builds use a separate staging API and matching staging frontend domain with their own APP_ORIGIN. Never allow arbitrary preview origins to access production sessions.

## 4. Verify before inviting designers

Open the private admin route described in [admin.md](admin.md). Register and approve a test designer, sign in, check profile settings and upload a sample image larger than 4.5 MB. Verify its thumbnail and original, create a marked copy, download via a private link in another browser, then trace it. Verify the three-download limit, PDF export, password recovery and weekly delivery to an authorized test mailbox. Check the API host remains online for Monday 09:00 IST reporting.

## 5. Updates and recovery

```bash
umask 077
python3 deploy/production.py backup > "trapbuti-$(date -u +%Y%m%dT%H%M%SZ).dump"
python3 deploy/production.py update
```

Check the backup command succeeded before updating. Keep encrypted off-host backups, separate copies of the secret files and a recovery policy for R2 objects. Database dumps omit image objects and cluster roles. Test restores in an isolated database with matching roles using pg_restore --exit-on-error. Do not remove the production database volume. For rollback restore a compatible application release and database snapshot together. Review any new grant scripts before updating an older installation.

## Verification performed in the workspace

The compiled API and Vercel-mode Next.js build ran locally on separate ports. A browser exercised registration, login, upload, private sharing, guest download and tracing with simulated storage. Caddy validated the API configuration. A temporary PostgreSQL instance accepted all three migrations and the role grants. A backup restored into a second database. The complete production Docker image build, public DNS, real certificates, Vercel hosting, live R2 and email delivery still require staging verification.
