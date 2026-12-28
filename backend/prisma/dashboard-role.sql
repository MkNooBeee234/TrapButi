\set ON_ERROR_STOP on
\getenv dashboard_password TB_DASHBOARD_PASSWORD
BEGIN;
CREATE ROLE trapbuti_dashboard LOGIN PASSWORD :'dashboard_password';
GRANT USAGE ON SCHEMA public TO trapbuti_dashboard;
GRANT SELECT (id,"designerId",code,"createdAt","deletedAt") ON designs TO trapbuti_dashboard;
GRANT SELECT ("designerId","designId","thumbnailKey") ON design_images TO trapbuti_dashboard;
GRANT SELECT ("designerId","archivedAt") ON traders TO trapbuti_dashboard;
GRANT SELECT (id,"designerId","designId","createdAt","designCode") ON shares TO trapbuti_dashboard;
GRANT SELECT ("designerId","shareId","expiresAt","revokedAt",downloads) ON share_links TO trapbuti_dashboard;
GRANT SELECT ("designerId","limitBytes","originalBytes","sharedBytes") ON storage_usage TO trapbuti_dashboard;
COMMIT;
