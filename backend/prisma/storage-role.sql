\set ON_ERROR_STOP on
BEGIN;
GRANT SELECT, INSERT ("designerId","requestedLimit") ON storage_requests TO trapbuti_dashboard;
CREATE UNIQUE INDEX IF NOT EXISTS pending_storage_per_designer ON storage_requests ("designerId") WHERE decision='PENDING';
CREATE INDEX IF NOT EXISTS storage_recent ON storage_requests ("designerId","createdAt" DESC);
COMMIT;
