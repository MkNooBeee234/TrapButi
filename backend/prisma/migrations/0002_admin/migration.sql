BEGIN;
ALTER TABLE designers ADD COLUMN "previousStatus" "AccountStatus" CHECK ("previousStatus" <> 'DELETED');
CREATE TABLE admin_login (
 id INTEGER PRIMARY KEY CHECK (id=1),
 "lastStep" BIGINT NOT NULL,
 "sessionHash" TEXT NOT NULL,
 "expiresAt" TIMESTAMPTZ(3) NOT NULL
);
COMMIT;
