\set ON_ERROR_STOP on
BEGIN;
GRANT UPDATE ("fullName",company,whatsapp) ON designers TO trapbuti_auth;
GRANT SELECT, UPDATE (language,theme,"updatedAt") ON designer_preferences TO trapbuti_auth;
COMMIT;
