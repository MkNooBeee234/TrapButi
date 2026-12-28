# Designer dashboard

The current workspace is provisioned. For a fresh deployment, install dependencies in both folders and follow the README to run migrations. Then provision the dashboard reader once per fresh database cluster from the repository root.

```bash
umask 077
export TB_DASHBOARD_PASSWORD=$(openssl rand -hex 32)
docker compose exec -T -e TB_DASHBOARD_PASSWORD db psql -U trapbuti <backend/prisma/dashboard-role.sql && printf '\nTB_DASHBOARD_PASSWORD=%s\n' "$TB_DASHBOARD_PASSWORD" >>.env
unset TB_DASHBOARD_PASSWORD
```

Compose supplies DASHBOARD_DATABASE_URL. For Node development set it in backend/.env to postgresql://trapbuti_dashboard:YOUR_DB_PASSWORD@127.0.0.1:15432/trapbuti using TB_DASHBOARD_PASSWORD. Never use the owner URL for dashboard reads.

The server sets the authenticated designer ID inside a read-only transaction with owner filters and PostgreSQL row policies. Data refreshes every minute and on focus. Totals exclude deleted designs and archived traders. The week starts Monday at midnight in India. Shares measure recorded events, not confirmed deliveries. The five soonest expiring active links are listed without passwords or tokens. Usage counts original and shared bytes in decimal MB.

Set R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY in the root .env for Compose or backend/.env for Node. Keep the bucket private. The API signs only the stored thumbnail key for five minutes. Missing credentials or images show an unavailable preview. See [photo storage](photos.md) for uploads and original viewing. See [trader management](traders.md). Detailed sharing history is pending.

Run test/dashboard.mjs from backend with a running isolated API, NODE_ENV=test, APP_ORIGIN, PORT, DATABASE_URL for a disposable database ending in _test and DASHBOARD_DATABASE_URL for its restricted reader. Provision the auth and reader roles first. Test fixtures are removed after the run.
