# Release verification

Use a development machine with Bash, Node 24, Docker, Python 3, OpenSSL and curl. Install dependencies in both folders with npm ci and run npm run db:generate in backend. Run from the project root.

```bash
./scripts/verify.sh
```

For desktop and mobile admin pagination checks, install Python Playwright and Chromium, then run the following command.

```bash
BROWSER_CHECK=1 ./scripts/verify.sh
```

The script builds both applications unless passed --built. Use that flag only when the current source has already been built. It creates a disposable PostgreSQL 17 container with a memory-backed data directory and random credentials. It applies the migrations and role scripts, starts the compiled API in test mode and the production standalone Next.js server on local ports, and uses a local storage substitute and file-based test mailbox. Exit cleanup stops the test processes and container. The optional browser check waits for a fresh authenticator interval and uses 25 temporary accounts.

## Coverage

The verification run includes eight image marking cases, registration, account approval, profile edits, password changes, administrator decisions, dashboard scope, storage upgrades, trader and image workflows, private copies, sharing, link limits, tracing, weekly reports and response headers. It measures 20 sequential warm login page responses on loopback. These timings exclude browser rendering, public network delays and simultaneous users.

## Operational changes

The frontend blocks framing, embedded objects and cross-origin form submissions. Both servers suppress referrers and MIME sniffing. API responses default to private, no-store. The admin interface displays up to 20 accounts per page. Its analytics still use the full authenticated account list. Trace Image accepts one active image check per API process to bound peak memory. Another simultaneous check receives HTTP 503 and a bilingual retry message. File and pixel limits still apply.

## Before production

Verify the final HTTPS domain, reverse proxy limits, private object storage and email delivery in staging. Check actual memory use for large images and representative concurrent traffic. The local suite does not verify external provider delivery, deployment or production capacity. See the module-specific guides for setup.
