# Private administrator setup

The private route is `/suppperrradmiiiinnnn`. It has no public navigation link. URLs can be discovered, so NestJS enforces administrator authentication and PostgreSQL restricts the management role.

## Database

The current workspace already has the migration and role. For a fresh installation follow the README through the database and API build. For an upgrade install dependencies, generate the Prisma client, run migrations with the owner DATABASE_URL and rebuild the backend. Once per fresh database cluster run from the root in Bash:

```bash
umask 077
export TB_ADMIN_PASSWORD=$(openssl rand -hex 32)
docker compose exec -T -e TB_ADMIN_PASSWORD db psql -U trapbuti <backend/prisma/admin-role.sql && printf '\nTB_ADMIN_PASSWORD=%s\n' "$TB_ADMIN_PASSWORD" >>.env
unset TB_ADMIN_PASSWORD
```

Compose supplies ADMIN_DATABASE_URL. For direct Node development set it in backend/.env using postgresql://trapbuti_manager:YOUR_DB_PASSWORD@127.0.0.1:15432/trapbuti with the generated TB_ADMIN_PASSWORD.

## Enroll the administrator

Use a private Bash terminal and the compiled backend. Choose a unique password of 12–128 characters. Keep credentials out of chat.

```bash
cd backend
read -r -p 'Admin email: ' admin_email
read -rs -p 'Admin password: ' admin_password
printf '\n'
printf '%s' "$admin_password" | npm run admin:init -- "$admin_email"
unset admin_password admin_email
```

The command creates backend/.env.admin with owner-only permissions and refuses to overwrite it. Open this file privately. In Google Authenticator choose **Enter a setup key**, use TrapButi as the account and ADMIN_TOTP_SECRET as a time-based key. Protect host access and keep a secure recovery copy. Restart the API or recreate the service with Compose 2.24 or newer. Use HTTPS in production.

## Behavior

- One environment-configured administrator has a single 30-minute session. A new login replaces the previous session. Reused time steps are rejected.
- Verify identities before approval. Admin-created accounts are immediately active with a random unknown password. Ask the designer to use Forgot password. Resend must be configured. No automatic creation email is sent.
- Suspension and deletion revoke sessions and reset codes. Recovery restores prior status within 30 days. The purge worker belongs to the scheduled jobs module. Expired records cannot be restored.
- Quotas use decimal MB. The panel can approve or decline existing requests. Designer submission belongs to the storage module.
- Run backend/test/admin.mjs only against an isolated test database ending in _test with separate test roles, a temporary test administrator and the test API.

## Account analytics

Rebuild the backend and frontend together after Module 14. Module 15 uses the existing administrator role and requires no additional database permissions.

The overview counts all active designers, accounts pending approval, non-deleted accounts with pending storage requests and active designers using at least 90% of their individual quotas. Select a card to display those accounts. Review queues start with the oldest entry. The storage queue uses the request date. High usage sorts by percentage of quota.

New accounts groups retained registrations by calendar date in India, including today and all statuses. Select 7 or 30 days, then select a bar to inspect a date. Deleted records disappear from this chart after permanent removal. Storage usage combines original and marked copy bytes across active accounts divided by their combined limits. The overview always describes the entire account list. Filters and search affect only the results below it.

Use Refresh for immediate updates. The page also refreshes when focused and every minute. The administrator cannot browse individual designs, traders or sharing records. Dashboard values come from the authenticated accounts response.

For integration checks use node test/admin.mjs from backend against an isolated migrated test database with test-only admin credentials. Never run it against a live database.
