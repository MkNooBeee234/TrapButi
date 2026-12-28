# Trader directory

Open Traders from the designer dashboard. Each account has an independent directory with two required fields, trader mobile number and company or shop name. A private trader contact has no login.

The existing traders table already enforces uniqueness by designer and normalized number. The application accepts ten-digit Indian mobile numbers, including Devanagari digits, and adds +91. Include the country calling code with + for other countries. Common spaces, parentheses, dots and hyphens are removed. The directory searches both names and numbers and displays 20 records per page.

Archive removes a contact from the active count and retains the same internal ID. An archived number remains reserved. Restore the archived contact to reuse it. Editing a contact does not rewrite shop names or numbers in past sharing records.

## Setup

The workspace database is already provisioned. On a new deployment follow the README for migrations and authentication, then provision the dedicated trader role once from the repository root.

```bash
umask 077
export TB_TRADER_PASSWORD=$(openssl rand -hex 32)
docker compose exec -T -e TB_TRADER_PASSWORD db psql -U trapbuti <backend/prisma/trader-role.sql && printf '\nTB_TRADER_PASSWORD=%s\n' "$TB_TRADER_PASSWORD" >>.env
unset TB_TRADER_PASSWORD
```

Compose provides TRADER_DATABASE_URL. For local Node development set it in backend/.env to postgresql://trapbuti_trader:YOUR_DB_PASSWORD@127.0.0.1:15432/trapbuti using TB_TRADER_PASSWORD. Restart the services. The role allows reading, creating and updating contacts under PostgreSQL row policies. It has no permission to delete records or change owners.

## API and verification

- GET /api/traders accepts q, archived and a zero-based page number. Avoid logging contact search terms at the reverse proxy.
- POST /api/traders accepts shopName and number.
- PATCH /api/traders/:id accepts the action edit with both fields, archive or restore. The frontend proxy receives the ID as a query parameter.
- For integration tests use a separate test API and disposable database ending in _test. Configure NODE_ENV=test, DATABASE_URL, AUTH_DATABASE_URL, DASHBOARD_DATABASE_URL, TRADER_DATABASE_URL, APP_ORIGIN and PORT. From backend run node test/traders.mjs. It removes test designers on completion.
