# Module 09 · Private marked copies

See [Module 10](sharing.md) for download and link delivery. See [Trace Image](trace.md) for Module 11.

## Installation

The current workspace is provisioned. For a fresh deployment apply existing migrations, configure authentication and private photo storage, then provision the marking role once per PostgreSQL cluster from the repository root.

```bash
umask 077
export TB_MARKING_PASSWORD=$(openssl rand -hex 32)
docker compose exec -T -e TB_MARKING_PASSWORD db psql -U trapbuti <backend/prisma/marking-role.sql && printf '\nTB_MARKING_PASSWORD=%s\n' "$TB_MARKING_PASSWORD" >>.env
unset TB_MARKING_PASSWORD
```

Compose supplies MARKING_DATABASE_URL. For Node development set it in backend/.env using postgresql://trapbuti_marking:YOUR_DB_PASSWORD@127.0.0.1:15432/trapbuti with the generated password. Keep DESIGN_DATABASE_URL configured for the cleanup worker.

## Behavior

MarkingService.createCopy takes the session cookie and a request containing designId, traderId and method (PNG or LINK). It creates one private copy. A previous share triggers confirmReshare with its last ID and date. After explicit confirmation, pass that ID as confirmedShareId. The service records the share, historical details, tracking ID and image reference together. These records measure generation, not delivery. The quota includes the full PNG size. Interrupted or superseded uploads enter the cleanup queue.

MarkingService.matchCopy takes a session cookie and PNG buffer. It retrieves historical details only for matching copies in that designer's workspace.

Sharp applies orientation and converts static JPEG, WebP or PNG images to 8-bit sRGB with alpha. The original stays untouched. One random UUID occupies the least significant blue bit of each of the first 128 pixels in row order, most significant payload bit first. No extra information is embedded. Source metadata is stripped. The encoded PNG is checked before upload. Original inputs need 128 or more pixels, at most 60 million pixels and at most 25 MiB. Extraction accepts PNGs up to 256 MiB and 60 million pixels. Bound concurrency according to available memory.

The ID can be altered, copied or lost through editing, compression or screenshots. It identifies an associated copy and cannot prove who forwarded it.

## Tests

From backend run npm run build and npm run test:lsb. For npm run test:marking use an isolated migrated database ending in _test, its owner DATABASE_URL and restricted AUTH_DATABASE_URL and MARKING_DATABASE_URL. Set NODE_ENV=test, TEST_S3_PORT to an unused loopback port, R2_BUCKET=private and R2_ACCOUNT_ID, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY to test. Run node test/storage-stub.mjs separately with the same environment. Verify real credentials with a private staging bucket before deployment.
