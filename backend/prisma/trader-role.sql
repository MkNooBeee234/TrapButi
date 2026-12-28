\set ON_ERROR_STOP on
\getenv trader_password TB_TRADER_PASSWORD
BEGIN;
CREATE ROLE trapbuti_trader LOGIN PASSWORD :'trader_password';
GRANT USAGE ON SCHEMA public TO trapbuti_trader;
GRANT SELECT, INSERT ("designerId",number,"shopName"), UPDATE (number,"shopName","archivedAt","updatedAt") ON traders TO trapbuti_trader;
COMMIT;
