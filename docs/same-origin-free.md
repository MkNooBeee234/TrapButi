# TrapButi · Free Same-Origin Deployment (No Domain Purchase Needed)

Run Frontend + Backend + PostgreSQL 17 + Caddy (automatic free HTTPS) on **one Linux VPS** using a free hostname (`duckdns.org` or `<VPS_IP>.sslip.io`).

## 1. Prerequisites
- Ubuntu 22.04 / 24.04 VPS (min 2 GB RAM, 20 GB+ disk), inbound TCP `80` and `443` open.
- Free hostname pointing to your VPS public IP:
  - Example A (DuckDNS): `https://trapbuti.duckdns.org`
  - Example B (sslip.io, zero signup): `https://203-0-113-10.sslip.io` (replace dots with dashes in your VPS IP)
- Cloudflare R2 private bucket + API token (`R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`).
- Resend API key + sender (`RESEND_API_KEY`, `MAIL_FROM`). Note: if you don't have a verified sending domain yet, email features (OTP/weekly reports) will remain inactive until you add one.

## 2. Install Docker, Node 24, Python 3 on the VPS
```bash
sudo apt update && sudo apt install -y ca-certificates curl python3 git
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
# Log out and log back in, then check:
docker compose version
```

Install Node.js 24 (for `admin-init.cjs`):
```bash
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt install -y nodejs
node -v
```

## 3. Clone & configure `.env.production`
```bash
git clone https://github.com/MkNooBeee234/TrapButi.git
cd TrapButi
python3 deploy/production.py init
```

Edit `.env.production` (no trailing slash on origins):
- `APP_ORIGIN=https://trapbuti.duckdns.org`
- `API_ORIGIN=https://trapbuti.duckdns.org`
- Fill in `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`
- Fill in `RESEND_API_KEY`, `MAIL_FROM`

## 4. Create the admin account
```bash
(
  cd backend
  npm ci && npm run db:generate && npm run build || exit 1
  read -rp 'Administrator email ' email
  read -rsp 'Administrator password ' password
  printf '\n'
  printf '%s' "$password" | node scripts/admin-init.cjs "$email"
)
chmod 600 .env.production backend/.env.admin
```
Enroll `ADMIN_TOTP_SECRET` from `backend/.env.admin` into Google Authenticator (time-based key).

## 5. Build & Start (First Install)
```bash
COMPOSE="docker compose -p trapbuti-prod --env-file .env.production -f docker-compose.yml -f compose.same-origin.yml"

$COMPOSE build backend migrate frontend
$COMPOSE up -d --wait db
$COMPOSE run --rm --no-deps migrate

# Install all 10 least-privilege DB roles in one transaction
python3 -c '
import os, pathlib, subprocess
env = dict(l.split("=",1) for l in pathlib.Path(".env.production").read_text().splitlines() if "=" in l)
roles = ["auth","admin","dashboard","design","trader","marking","reports"]
parts = ["BEGIN;"]
for r in roles + ["sharing","storage","profile"]:
    lines = pathlib.Path(f"backend/prisma/{r}-role.sql").read_text().splitlines()
    parts.extend(x for x in lines if x.strip() not in ("BEGIN;","COMMIT;"))
parts.append("COMMIT;")
flags = [v for r in roles for v in ("-e", f"TB_{r.upper()}_PASSWORD")]
subprocess.run(["docker","compose","-p","trapbuti-prod","--env-file",".env.production","-f","docker-compose.yml","-f","compose.same-origin.yml","exec","-T",*flags,"db","psql","-U","trapbuti","-v","ON_ERROR_STOP=1"], input="\n".join(parts)+"\n", text=True, check=True, env={**os.environ, **env})
'

$COMPOSE up -d --wait backend frontend edge
$COMPOSE ps
```

Check health:
```bash
curl -fsS https://trapbuti.duckdns.org/api/health
```
Then open `https://trapbuti.duckdns.org` in your browser (admin route: `/suppperrradmiiiinnnn`).

## 6. Updates & Backups
```bash
umask 077
docker compose -p trapbuti-prod --env-file .env.production -f docker-compose.yml -f compose.same-origin.yml exec -T db pg_dump -Fc -U trapbuti trapbuti > "trapbuti-$(date -u +%Y%m%dT%H%M%SZ).dump"
docker compose -p trapbuti-prod --env-file .env.production -f docker-compose.yml -f compose.same-origin.yml build backend migrate frontend
docker compose -p trapbuti-prod --env-file .env.production -f docker-compose.yml -f compose.same-origin.yml run --rm --no-deps migrate
docker compose -p trapbuti-prod --env-file .env.production -f docker-compose.yml -f compose.same-origin.yml up -d --wait backend frontend edge
```
