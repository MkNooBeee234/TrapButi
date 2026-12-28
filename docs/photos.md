# Private design photos

Use a private R2 bucket with public access disabled. Set R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY in the root .env for Compose or backend/.env for Node. Use bucket-scoped credentials for object reads, writes and deletes. Never expose them in frontend variables. The API signs thumbnail URLs for five minutes and original URLs for one minute. Anyone with a signed URL can use it until expiry or object removal.

## Database and deployment

The current workspace already has the database migration and design role. For a fresh installation or upgrade, install dependencies in both folders, apply all Prisma migrations and generate the client as described in the README. Set up the auth and dashboard roles. Run this once from the repository root for the design role.

```bash
umask 077
export TB_DESIGN_PASSWORD=$(openssl rand -hex 32)
docker compose exec -T -e TB_DESIGN_PASSWORD db psql -U trapbuti <backend/prisma/design-role.sql && printf '\nTB_DESIGN_PASSWORD=%s\n' "$TB_DESIGN_PASSWORD" >>.env
unset TB_DESIGN_PASSWORD
```

Compose supplies DESIGN_DATABASE_URL. For local Node use postgresql://trapbuti_design:YOUR_DB_PASSWORD@127.0.0.1:15432/trapbuti in backend/.env with the generated password. Restart services. Allow at least 26 MiB per request through the reverse proxy. Set per-client request limits and concurrency bounds appropriate for the host because uploads use memory.

## Behavior

- The gallery picker accepts multiple files. The camera picker requests the rear camera where supported. Desktop browsers may open a file chooser. Each file is sent separately. Leave the page open until completion. Review the gallery before retrying a network interruption.
- Static JPEG, PNG and WebP images up to 25 MiB and 60 million pixels are supported. Originals retain their metadata. Sharp applies orientation and center-crops a separate WebP preview at 640 by 480. Originals and shared copies count toward quota. Thumbnails do not.
- Edit the visible ID by opening a design. Codes are uppercase, one to 40 characters and unique per designer. The sequence skips reserved codes. The internal UUID never changes.
- Deletion removes the original metadata, reclaims its bytes and marks the design deleted. The visible ID at deletion remains reserved. Previously shared copies, share records and tracking IDs remain. Two object deletes are queued transactionally and attempted immediately. A background task retries while the API runs. Interrupted uploads are eligible for cleanup after an hour. Monitor image_cleanup for overdue rows.

## Tests

Use isolated roles and an empty database ending in _test. Set NODE_ENV=test, TEST_S3_PORT to a free loopback port, R2_BUCKET=private and all three R2 account and credential values to test. Set DATABASE_URL, AUTH_DATABASE_URL, DESIGN_DATABASE_URL, DASHBOARD_DATABASE_URL, APP_ORIGIN and PORT to the local test environment. Run node test/storage-stub.mjs and the compiled API in separate terminals, then node test/designs.mjs from backend. The in-memory stub simulates object operations only. It does not validate Cloudflare credentials or signatures. Verify a full round trip in a private staging bucket before deployment.
