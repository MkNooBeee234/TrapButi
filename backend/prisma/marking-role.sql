\set ON_ERROR_STOP on
\getenv marking_password TB_MARKING_PASSWORD
BEGIN;
CREATE ROLE trapbuti_marking LOGIN PASSWORD :'marking_password';
GRANT USAGE ON SCHEMA public TO trapbuti_marking;
GRANT SELECT (id,status) ON designers TO trapbuti_marking;
GRANT SELECT (id,code,"designerId","deletedAt") ON designs TO trapbuti_marking;
GRANT SELECT ("designerId","designId","objectKey",bytes) ON design_images TO trapbuti_marking;
GRANT SELECT (id,"designerId","archivedAt","shopName",number) ON traders TO trapbuti_marking;
GRANT SELECT,INSERT ON shares,tracking_records,shared_images TO trapbuti_marking;
GRANT SELECT, UPDATE ("originalBytes","sharedBytes","updatedAt") ON storage_usage TO trapbuti_marking;
GRANT SELECT (id,due),INSERT,UPDATE (due),DELETE ON image_cleanup TO trapbuti_marking;
COMMIT;
