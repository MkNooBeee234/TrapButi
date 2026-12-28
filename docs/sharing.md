# Module 10 · Sharing designs

Complete the [marked copy setup](marking.md) first. Apply the additional permissions once as database owner after marking-role.sql. For the default Compose database run this from the project root.

```sh
docker compose exec -T db psql -U trapbuti -v ON_ERROR_STOP=1 <backend/prisma/sharing-role.sql
```

Set APP_ORIGIN to the public HTTPS frontend origin. Keep the R2 bucket private. Exclude link tokens and passwords from logs and analytics. Configure per-client rate limits at the ingress since the API's in-memory limits may group clients behind a proxy and reset on restart.

## Designer workflow

Open a design, choose Share design, select active traders and review. Confirm repeat shares individually. Each recipient gets a new tracking ID. Download individual PNGs now or from history. Send the PNG as a file to preserve its hidden ID.

For private links, enter a password of 8–128 characters for each trader. Copy the links before closing. Only hashes are stored for the tokens and passwords. Send each link manually and send its password separately. Recipients need no account.

Each link expires after 24 hours or three authorized download starts. Interrupted transfers can consume a slot. Expiry leaves the private copy and history intact.

## Verification

Follow the isolated database and storage stub instructions in [marked copy tests](marking.md). Apply the sharing permissions to the test marking role. From backend run npm run build and npm run test:sharing with the same test environment. Verify private R2 access and HTTPS links in staging before launch.
