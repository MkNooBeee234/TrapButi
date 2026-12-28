"""TrapButi API deployment helper. Run on the target Linux server."""
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys

root = Path(__file__).resolve().parent.parent
os.chdir(root)
os.umask(0o077)
env = root / ".env.production"
roles = ["auth", "admin", "dashboard", "design", "trader", "marking", "reports"]
passwords = ["POSTGRES_PASSWORD"] + ["TB_" + r.upper() + "_PASSWORD" for r in roles]
required = ["APP_ORIGIN", "API_ORIGIN", "R2_ACCOUNT_ID", "R2_BUCKET",
            "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "RESEND_API_KEY", "MAIL_FROM"]
compose = ["docker", "compose", "-p", "trapbuti-production", "--env-file", str(env),
           "-f", "docker-compose.yml", "-f", "compose.production.yml"]

def run(*args, **kwargs):
    return subprocess.run(compose + list(args), check=True, **kwargs)

def create():
    with env.open("x") as f:
        for name in passwords:
            print(name + "=" + secrets.token_hex(32), file=f)
        for name in required:
            print(name + "=", file=f)
    print("Created .env.production. Complete the empty fields before launch.")

def check():
    admin = root / "backend/.env.admin"
    for path in [env, admin]:
        if not path.is_file() or path.stat().st_mode & 0o077:
            sys.exit("Missing file or permissions too broad. Use chmod 600 on " + str(path))
    config = json.loads(run("--profile","tools","config","--format","json",capture_output=True).stdout)["services"]
    settings = config["backend"]["environment"]
    api = config["edge"]["environment"]["API_ORIGIN"]
    app = settings["APP_ORIGIN"]
    for name in required[2:] + ["ADMIN_EMAIL","ADMIN_PASSWORD_HASH","ADMIN_TOTP_SECRET"]:
        if not settings.get(name,"").strip():
            sys.exit("Missing " + name)
    if not all(re.fullmatch(r"https://[a-z0-9-]+(?:\.[a-z0-9-]+){2,}", x) for x in [app,api]) or app==api or app.split(".",1)[1]!=api.split(".",1)[1]:
        sys.exit("Use separate sibling HTTPS domains without trailing slashes")
    if any(config[name].get("ports") for name in ["backend","db"]):
        sys.exit("Unexpected published database or API port")
    for name in ["DATABASE_URL"] + [role.upper()+"_DATABASE_URL" for role in roles]:
        url = config["migrate" if name=="DATABASE_URL" else "backend"]["environment"][name]
        match = re.fullmatch(r"postgresql://\w+:([0-9a-f]{64})@db:5432/trapbuti",url)
        if not match:
            sys.exit("Invalid generated password for " + name)
        if name!="DATABASE_URL":
            os.environ["TB_"+name.split("_")[0]+"_PASSWORD"]=match.group(1)
    print("Configuration valid. Provider credentials are checked separately.",file=sys.stderr)

def install_roles():
    # Each role script normally opens its own transaction. Install as one unit here.
    parts=["BEGIN;"]
    for role in roles + ["sharing","storage","profile"]:
        lines = Path("backend/prisma/"+role+"-role.sql").read_text().splitlines()
        parts.extend(line for line in lines if line.strip() not in ("BEGIN;","COMMIT;"))
    parts.append("COMMIT;")
    flags=[v for name in passwords[1:] for v in ("-e",name)]
    run("exec","-T",*flags,"db","psql","-U","trapbuti","-v","ON_ERROR_STOP=1",input="\n".join(parts)+"\n",text=True)

def main():
    action=sys.argv[1] if len(sys.argv)>1 else ""
    if action=="init":
        return create()
    if action not in ("check","install","update","backup"):
        sys.exit("Choose init, check, install, update or backup")
    check()
    if action=="check":
        return
    if action=="backup":
        run("exec","-T","db","pg_dump","-Fc","-U","trapbuti","trapbuti",stdout=sys.stdout.buffer)
        return
    run("build","backend","migrate")
    run("up","-d","--wait","db")
    run("run","--rm","--no-deps","migrate")
    if action=="install":
        install_roles()
    run("up","-d","--wait","backend","edge")
    run("ps")

if __name__=="__main__":
    main()
