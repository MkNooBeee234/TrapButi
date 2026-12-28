# Module 12 · Weekly reports

Open Weekly reports on the dashboard or go to Sharing History. Select a Monday to view the week or download its PDF. The dashboard supports English and Hindi. The email summary and PDF labels use English. Each email contains the same report as a PDF attachment, including private trader details. Verify designer email addresses before approving accounts.

## Setup

After the database migrations, set TB_REPORTS_PASSWORD to a new random URL-safe password in the root .env file. Export the same value in the shell. Run once as database owner from the project root.

```sh
docker compose exec -T -e TB_REPORTS_PASSWORD db psql -U trapbuti < backend/prisma/reports-role.sql
```

The supplied Compose configuration builds REPORTS_DATABASE_URL from that password. For a standalone backend supply REPORTS_DATABASE_URL with the trapbuti_reports login and the same database used for authentication. Keep the role private. Configure APP_ORIGIN with the public HTTPS frontend origin, RESEND_API_KEY and MAIL_FROM with a verified Resend sender. Rebuild and start the backend and frontend. Never put database or mail credentials in the frontend.

## Schedule and counting

Keep the API running. The backend checks at startup and every quarter hour. Monday at 09:00 Asia/Kolkata is the first eligible run for the preceding Monday through Sunday. After downtime the latest due week is generated. Extended outages spanning multiple Mondays require separate recovery for older weeks. Active designers registered before the reporting period ended receive a report even with zero shares.

Reports count distinct design codes and individual share records, including repeat shares of the same design to the same trader across weeks. They reflect creation of marked copies, not confirmed delivery. Download counts cover authorized link download starts before the end of the reported week for links created that week. Later starts do not change a saved snapshot. Direct PNG delivery cannot be measured.

Database uniqueness prevents duplicate reports. A failed email leaves the report accessible. The job retries failed messages every quarter hour while that week is current. SENT means the provider accepted the message. Monitor email_logs for purpose WEEKLY and failed deliveries. Report rows and associated mail logs expire one calendar year after creation. Source sharing history and copies already emailed or downloaded are separate.

## Test

Use an isolated migrated database ending in _test with the auth and reporting roles installed. From backend set NODE_ENV=test, DATABASE_URL for the owner, AUTH_DATABASE_URL and REPORTS_DATABASE_URL for their scoped roles and TEST_MAIL_DIR to an empty private directory. Run npm run build and npm run test:reports. Test mode writes messages locally without sending them to Resend.
