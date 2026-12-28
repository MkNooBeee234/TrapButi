# Module 02 database

## Reproduce locally

Use Node 24 and the root .env from the setup guide. The development override binds PostgreSQL to loopback only. Use this combination consistently during local database work.

```sh
docker compose -f docker-compose.yml -f docker-compose.local.yml up -d --wait db
cd backend
npm ci
export DATABASE_URL="postgresql://trapbuti:$(sed -n 's/^POSTGRES_PASSWORD=//p' ../.env)@127.0.0.1:15432/trapbuti"
npm run validate
npm run db:generate
npm run db:deploy
npm run db:status
npm run build
docker compose exec -T db psql -U trapbuti <prisma/check.sql
```

Use the generated hexadecimal password. Run tests only on local development data. The SQL suite creates a test role and fixtures inside a rolled-back transaction. It needs role creation privileges. Deploy migrations before application startup. Do not substitute db push, which omits SQL triggers, checks and policies.

## Contracts for later modules

* Designer creation initializes preferences and quota automatically. Normalize email to lowercase, trader numbers to international format including +, and design codes to uppercase. Allocate sequential codes with an atomic counter update in a transaction, skipping manually reserved codes.
* One original per design. To delete an original, delete its image row and timestamp the design in the same transaction. Archive traders by setting archivedAt. Preserve parent rows for historical shares. Hard deletes cascade and are reserved for final account purging. Schedule purgeAt exactly 720 hours after deletedAt. The purge worker must handle R2 objects separately.
* Store one share per recipient with historical code, shop and number. Create the tracking record, marked image and optional link atomically. Counters use decimal bytes, excluding thumbnails. Only metadata is stored in PostgreSQL. Plan compensation for failed R2 writes.
* After password verification, insert a download log in a transaction to reserve one of three downloads. The trigger rejects exhausted, expired or revoked links. Never increment downloads separately. The limit measures authorized requests, not successful network transfers.
* Weekly reports use Monday dates in Asia/Kolkata. Email logs record delivery separately. Admin credentials remain external. Store only hashes for passwords, invitations, tokens and OTPs.
* Tenant policies require a restricted non-owner role without BYPASSRLS. Within each authenticated transaction set app.designer_id via parameterized set_config with local=true. Never accept this identity from a client. The local Compose database owner bypasses policies. Provision least-privileged runtime roles and implement authorization, restricted admin operations and public link access before production. No login, upload, sharing, backup or scheduling services run in this module.
