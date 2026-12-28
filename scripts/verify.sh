#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
root=$PWD
if [[ ${1:-} != --built ]]; then
 (cd backend && npm run build)
 (cd frontend && npm run build)
fi
test -f frontend/.next/standalone/server.js
temp=$(mktemp -d)
pids=()
links=()
db=""
cleanup(){
 for link in "${links[@]}"; do unlink "$link"; done
 for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null || true; done
 if [[ -n "$db" ]];then docker stop -t 2 "$db" >/dev/null;fi
 node -e 'require("fs").rmSync(process.argv[1],{recursive:true,force:true})' "$temp"
}
trap cleanup EXIT
export NODE_ENV=test TEST_MAIL_DIR="$temp/mail" R2_ACCOUNT_ID=test R2_ACCESS_KEY_ID=test R2_SECRET_ACCESS_KEY=test R2_BUCKET=private
mkdir "$TEST_MAIL_DIR"
export POSTGRES_PASSWORD=$(openssl rand -hex 24)
export TB_AUTH_PASSWORD=$POSTGRES_PASSWORD TB_ADMIN_PASSWORD=$POSTGRES_PASSWORD TB_DASHBOARD_PASSWORD=$POSTGRES_PASSWORD TB_MARKING_PASSWORD=$POSTGRES_PASSWORD TB_DESIGN_PASSWORD=$POSTGRES_PASSWORD TB_REPORTS_PASSWORD=$POSTGRES_PASSWORD TB_TRADER_PASSWORD=$POSTGRES_PASSWORD
db=$(docker run --rm -d --tmpfs /var/lib/postgresql/data -p 127.0.0.1::5432 -e POSTGRES_PASSWORD -e POSTGRES_DB=trapbuti_test -e TB_AUTH_PASSWORD -e TB_ADMIN_PASSWORD -e TB_DASHBOARD_PASSWORD -e TB_MARKING_PASSWORD -e TB_DESIGN_PASSWORD -e TB_REPORTS_PASSWORD -e TB_TRADER_PASSWORD postgres:17-alpine)
for i in {1..60};do docker exec "$db" pg_isready -h 127.0.0.1 -U postgres -d trapbuti_test >/dev/null && break;sleep 1;done
cat backend/prisma/migrations/*/migration.sql backend/prisma/{admin,auth,dashboard,design,trader,marking,sharing,reports,storage,profile}-role.sql | docker exec -i "$db" psql -q -U postgres -d trapbuti_test -v ON_ERROR_STOP=1
address=$(docker port "$db" 5432/tcp)
url(){ printf 'postgresql://%s:%s@%s/trapbuti_test' "$1" "$POSTGRES_PASSWORD" "$address"; }
export DATABASE_URL=$(url postgres) ADMIN_DATABASE_URL=$(url trapbuti_manager)
for role in auth dashboard design trader marking reports; do export "${role^^}_DATABASE_URL=$(url trapbuti_$role)"; done
read -r PORT web TEST_S3_PORT < <(python3 -c 'import socket
s=[socket.socket() for _ in range(3)]
for x in s:x.bind(("127.0.0.1",0))
print(*(x.getsockname()[1] for x in s))')
export PORT TEST_S3_PORT APP_ORIGIN=http://127.0.0.1:$web API_INTERNAL_URL=http://127.0.0.1:$PORT
cd backend
export ADMIN_EMAIL=admin@example.invalid TEST_PW=$(openssl rand -hex 24)
export ADMIN_PASSWORD_HASH=$(node -e 'require("./dist/auth/core").hash(process.env.TEST_PW).then(console.log)')
export ADMIN_TOTP_SECRET=$(node -e 'console.log(new (require("otpauth").Secret)().base32)')
node test/storage-stub.mjs & pids+=($!)
node dist/main.js >"$temp/api.log" & pids+=($!)
webdir="$root/frontend/.next/standalone"
for path in public .next/static; do
 if [[ ! -e "$webdir/$path" ]];then
  ln -s "$root/frontend/$path" "$webdir/$path"
  links+=("$webdir/$path")
 fi
done
NODE_ENV=production PORT=$web HOSTNAME=127.0.0.1 node "$webdir/server.js" >"$temp/web.log" & pids+=($!)
for path in "$API_INTERNAL_URL/api/health" "$APP_ORIGIN/login";do
 curl --retry 15 --retry-delay 1 --retry-connrefused -fs "$path" >/dev/null
done
for suite in lsb auth admin dashboard traders designs marking sharing reports delivery;do
 echo "Running $suite"
 node "test/$suite.mjs"
done
if [[ ${BROWSER_CHECK:-0} == 1 ]];then
 docker exec -i "$db" psql -v ON_ERROR_STOP=1 -U postgres -d trapbuti_test <<'SQL'
INSERT INTO designers ("fullName",email,whatsapp,"passwordHash",status)
 SELECT 'Sample '||n,'sample'||n||'@example.invalid','+919000000000','fixture','ACTIVE'
 FROM generate_series(1,25) n;
SQL
 python3 test/paging.py
fi
