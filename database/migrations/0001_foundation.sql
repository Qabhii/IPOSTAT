-- 0001_foundation (Approval A06, Stage 2A.1)
--
-- Creates the empty application schema only. IPO domain tables are excluded
-- from A06 and need their own approval (G0, GA-entry with SD-07, SD-11, SD-13
-- and SD-14) after the Revision 4 documentation remediation.
--
-- The runner wraps this file in a transaction and records it in
-- ipostat_meta.schema_migrations; do not add BEGIN or COMMIT here.

CREATE SCHEMA IF NOT EXISTS ipostat;

COMMENT ON SCHEMA ipostat IS
  'IPO STAT application schema. Intentionally empty in Stage 2A.1 (Approval A06).';

-- Nobody but the schema owner may create objects in the application schema
-- or in public. (PostgreSQL 15+ already removes CREATE on public from PUBLIC;
-- this keeps the rule explicit.)
REVOKE ALL ON SCHEMA ipostat FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
