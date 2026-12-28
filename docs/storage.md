# Storage limits and upgrade requests

After [dashboard setup](dashboard.md) and [administrator setup](admin.md), apply the grants and indexes as database owner before starting the updated API.

```sh
docker compose exec -T db psql -U trapbuti < backend/prisma/storage-role.sql
```

If an older installation has multiple pending requests for the same designer, review those in the admin panel and resolve duplicates before applying the unique index. The script leaves existing data intact. The dashboard role may read its designer's requests and insert a requested total. It cannot decide requests or modify quotas.

## Usage

Open Settings or follow Request more storage under the storage meter. Enter the desired total in whole decimal MB. An account with 500 MB that needs another 200 MB should request 700 MB. The database counts both originals and marked copies against the current limit. Only one request can be pending per designer.

Administrators review the request under Storage requests. Approval updates the limit and decision in one transaction. Declining leaves capacity unchanged. A manual quota increase that meets the requested total also resolves the pending request. Designers can see their five latest requests in Settings. The dashboard refreshes on focus and every minute.

## Verification

On a separate migrated database ending in _test, apply the same role grants. Start the test API with isolated database URLs, test administrator credentials and APP_ORIGIN. From backend run node test/dashboard.mjs and node test/admin.mjs. These tests create temporary fixtures. Never use production accounts.
