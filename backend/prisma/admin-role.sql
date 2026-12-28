\set ON_ERROR_STOP on
\getenv admin_password TB_ADMIN_PASSWORD
BEGIN;
CREATE ROLE trapbuti_manager LOGIN PASSWORD :'admin_password';
GRANT USAGE ON SCHEMA public TO trapbuti_manager;
GRANT SELECT,INSERT,UPDATE ON admin_login TO trapbuti_manager;
GRANT SELECT (id,"approvedAt","fullName",email,whatsapp,company,status,"previousStatus","createdAt","purgeAt"),
 INSERT ("fullName",email,whatsapp,company,"passwordHash",status,"approvedAt"),
 UPDATE (status,"previousStatus","approvedAt","deletedAt","purgeAt","updatedAt") ON designers TO trapbuti_manager;
GRANT INSERT ON designer_preferences,storage_usage,audit_logs TO trapbuti_manager;
GRANT SELECT, UPDATE ("limitBytes","updatedAt") ON storage_usage TO trapbuti_manager;
GRANT SELECT, UPDATE (decision,"decidedAt","updatedAt") ON storage_requests TO trapbuti_manager;
GRANT SELECT ("designerId"), UPDATE ("revokedAt") ON sessions TO trapbuti_manager;
GRANT SELECT ("designerId"), UPDATE ("consumedAt") ON password_otps TO trapbuti_manager;
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['designers','designer_preferences','storage_usage','audit_logs','sessions','password_otps','storage_requests'] LOOP
  EXECUTE format('CREATE POLICY manager_service ON %I TO trapbuti_manager USING (true) WITH CHECK (true)',t);
 END LOOP;
END $$;
COMMIT;
