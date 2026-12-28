-- Run once as database owner with psql and TB_AUTH_PASSWORD set in its environment.
\set ON_ERROR_STOP on
\getenv auth_password TB_AUTH_PASSWORD
BEGIN;
CREATE ROLE trapbuti_auth LOGIN PASSWORD :'auth_password';
GRANT USAGE ON SCHEMA public TO trapbuti_auth;
GRANT SELECT, INSERT ON designers TO trapbuti_auth;
GRANT UPDATE ("passwordHash","updatedAt") ON designers TO trapbuti_auth;
GRANT INSERT ON designer_preferences,storage_usage,audit_logs TO trapbuti_auth;
GRANT SELECT ON audit_logs TO trapbuti_auth;
GRANT SELECT,INSERT,UPDATE ON invitations,sessions,password_otps,email_logs TO trapbuti_auth;
GRANT DELETE ON invitations TO trapbuti_auth;
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['designers','designer_preferences','storage_usage','audit_logs','sessions','invitations','password_otps','email_logs'] LOOP
  EXECUTE format('CREATE POLICY auth_service ON %I TO trapbuti_auth USING (true) WITH CHECK (true)',t);
 END LOOP;
END $$;
COMMIT;
