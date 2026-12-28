\set ON_ERROR_STOP on
\getenv design_password TB_DESIGN_PASSWORD
BEGIN;
CREATE ROLE trapbuti_design LOGIN PASSWORD :'design_password';
GRANT USAGE ON SCHEMA public TO trapbuti_design;
GRANT SELECT (id,status,"nextDesignNumber"), UPDATE ("nextDesignNumber","updatedAt") ON designers TO trapbuti_design;
GRANT SELECT, INSERT, UPDATE (code,"deletedAt","updatedAt") ON designs TO trapbuti_design;
GRANT SELECT, INSERT, DELETE ON design_images TO trapbuti_design;
GRANT SELECT, UPDATE ("originalBytes","sharedBytes","updatedAt") ON storage_usage TO trapbuti_design;
GRANT SELECT, INSERT, UPDATE, DELETE ON image_cleanup TO trapbuti_design;
COMMIT;
