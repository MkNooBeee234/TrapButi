\set ON_ERROR_STOP on
BEGIN;
GRANT SELECT, INSERT, UPDATE (downloads,"updatedAt") ON share_links TO trapbuti_marking;
GRANT INSERT ("designerId","linkId") ON download_logs TO trapbuti_marking;
-- Before designer scope is known, allow only the link matching the supplied digest.
CREATE POLICY lookup_download ON share_links FOR SELECT TO trapbuti_marking
 USING ("tokenHash"=nullif(current_setting('app.link_digest',true),''));
COMMIT;
