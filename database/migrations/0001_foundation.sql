-- 0001_foundation
--
-- Creates the empty application schema only. Domain tables are added by later
-- migrations.
--
-- The runner wraps this file in a transaction and records it in
-- ipostat_meta.schema_migrations; do not add BEGIN or COMMIT here.

CREATE SCHEMA IF NOT EXISTS ipostat;

COMMENT ON SCHEMA ipostat IS
  'IPO STAT application schema. Created empty; domain tables are added by later migrations.';

-- Nobody but the schema owner may create objects in the application schema
-- or in public. (PostgreSQL 15+ already removes CREATE on public from PUBLIC;
-- this keeps the rule explicit.)
REVOKE ALL ON SCHEMA ipostat FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
