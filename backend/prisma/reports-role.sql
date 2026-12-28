\set ON_ERROR_STOP on
\getenv reports_password TB_REPORTS_PASSWORD
BEGIN;
CREATE ROLE trapbuti_reports LOGIN PASSWORD :'reports_password';
GRANT USAGE ON SCHEMA public TO trapbuti_reports;
GRANT SELECT (id,email,status,"createdAt") ON designers TO trapbuti_reports;
CREATE POLICY report_roster ON designers FOR SELECT TO trapbuti_reports USING(status='ACTIVE');
GRANT SELECT ON shares,weekly_reports TO trapbuti_reports;
GRANT SELECT (id,"designerId","shareId") ON share_links TO trapbuti_reports;
GRANT SELECT ("linkId","designerId","createdAt") ON download_logs TO trapbuti_reports;
GRANT INSERT,DELETE ON weekly_reports TO trapbuti_reports;
CREATE POLICY expire_reports ON weekly_reports FOR DELETE TO trapbuti_reports USING ("createdAt"<=now()-interval '1 year');
CREATE POLICY expired_rows ON weekly_reports FOR SELECT TO trapbuti_reports USING ("createdAt"<=now()-interval '1 year');
GRANT SELECT,INSERT,UPDATE(status,"sentAt","providerId","updatedAt") ON email_logs TO trapbuti_reports;
CREATE INDEX report_pairs ON shares ("designerId","designId","traderId","createdAt",id);
CREATE INDEX report_expiry ON weekly_reports ("createdAt");
COMMIT;
