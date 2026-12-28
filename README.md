# TrapButi · Module 17

**Vercel deployment** · Start with [the production guide](docs/production.md). Use the frontend directory as the Vercel project root.

Next.js and NestJS now support public and invited designer registration, approval checks, sign-in, sign-out and password recovery. The dashboard uses authenticated PostgreSQL data. See [dashboard setup](docs/dashboard.md) before starting the application. Set up [private photo storage](docs/photos.md) before uploading. See [private administrator setup](docs/admin.md).
 
See [trader directory setup](docs/traders.md) for the required database role.
See [private marked copies](docs/marking.md) for storage and testing.
See [sharing and download setup](docs/sharing.md) for Module 10.
See [Trace Image](docs/trace.md) for Module 11.
See [weekly reports](docs/reports.md) for Module 12.
See [storage requests](docs/storage.md) for Module 13.
See [designer profile and account settings](docs/profile.md) for Module 14.
See [admin analytics](docs/admin.md#account-analytics) for Module 15.
See [release verification](docs/verification.md) for Module 16.

## Local setup

Use Node 24, OpenSSL and Docker Compose v2. Use a fresh PostgreSQL cluster or an existing Module 02 database. Preserve existing passwords. Run these commands from the root once for a new installation.

```sh
umask 077
test -f .env || printf 'POSTGRES_PASSWORD=%s\n' "$(openssl rand -hex 32)" >.env
grep -q '^TB_AUTH_PASSWORD=.' .env || printf '\nTB_AUTH_PASSWORD=%s\n' "$(openssl rand -hex 32)" >>.env
export TB_AUTH_PASSWORD=$(sed -n 's/^TB_AUTH_PASSWORD=//p' .env | tail -1)
docker compose -f docker-compose.yml -f docker-compose.local.yml up -d --wait db
export DATABASE_URL="postgresql://trapbuti:$(sed -n 's/^POSTGRES_PASSWORD=//p' .env)@127.0.0.1:15432/trapbuti"
(cd backend && npm ci && npm run db:deploy && npm run db:generate && npm run build)
docker compose exec -T -e TB_AUTH_PASSWORD db psql -U trapbuti <backend/prisma/auth-role.sql
```

The role script is a one-time provisioning step. It grants the auth service access to account data without access to photographs or traders. Use DATABASE_URL only for migrations. See [database notes](docs/database.md).

For Docker, fill in APP_ORIGIN, RESEND_API_KEY and MAIL_FROM in root .env and run `docker compose up --build -d --wait`. For local Node development, keep the database running with the local override. Start the API in the setup shell with the following commands and start the frontend separately with `cd frontend && npm ci && npm run dev`.

```sh
export AUTH_DATABASE_URL="postgresql://trapbuti_auth:$TB_AUTH_PASSWORD@127.0.0.1:15432/trapbuti"
unset DATABASE_URL TB_AUTH_PASSWORD
cd backend
npm run dev
```

Use http://localhost:3000. Set APP_ORIGIN to the exact browser origin without a trailing slash. Use HTTPS beyond loopback. For Node development put Resend settings in backend/.env. Use an authorized sender. Without these values email delivery fails and is recorded in email_logs. Password recovery deliberately gives the same response for eligible and unknown addresses.

## Current behavior

- New accounts require approval. The API checks ACTIVE on login and session lookup. No public approval route exists. Use the private administrator panel to approve registrations.
- Invitations are available under Settings. They are tied to an email, single use and valid for seven days. Passwords require 12–128 characters. Indian mobile numbers without a country code receive +91.
- Opaque HttpOnly sessions expire in 12 hours. Token digests are stored in PostgreSQL. Reset codes expire after five minutes, with five attempts and a 60-second resend delay. A reset revokes existing sessions.
- The in-memory request limiter sees the frontend proxy as a shared client. Configure per-client limits at a trusted ingress and shared rate-limit storage before multi-instance deployment. No public deployment is included.
- Frontend requests use the same-origin /api/auth proxy. Set API_INTERNAL_URL if NestJS runs elsewhere. Protect all future data endpoints independently of the browser UI.

## Integration test

Use a disposable separate PostgreSQL cluster and a database ending in _test. Run migration and role setup there. Start the compiled backend with NODE_ENV=test, AUTH_DATABASE_URL for that role and TEST_MAIL_DIR pointing to an empty private temporary directory. Test messages are captured locally there. Start the frontend and set APP_ORIGIN consistently. In a separate test shell set NODE_ENV=test, APP_ORIGIN, TEST_MAIL_DIR and the owner DATABASE_URL for the test database. Run `node backend/test/auth.mjs`. It simulates approval only for generated fixtures and removes them afterwards. Discard the private message directory after the run.
