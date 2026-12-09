-- 0002_research_domain (Approval A08: provider-independent research persistence)
--
-- Minimum domain schema for database-backed IPO research:
--   * canonical IPO records and provider identifier mappings;
--   * append-only observations (schedule, lifecycle, price, GMP, subscription,
--     listing) with revisions, so every historical change is kept;
--   * unchanged confirmations, ingestion batches, synchronization runs,
--     quarantine records and provider usage;
--   * a rights gate: only sources whose storage AND display permission has been
--     recorded can be written or read;
--   * least-privilege roles: the API reads only the ipostat_read views, the
--     loader (ingestion worker) writes only what ingestion needs.
--
-- The runner wraps this file in one transaction; do not add BEGIN or COMMIT.
-- Restrictive format: ASCII only, no backslash.

-- ---------------------------------------------------------------------------
-- Roles. NOLOGIN privilege groups are created here (idempotent). The two
-- LOGIN identities, which carry passwords, are created by the operator step
-- `pnpm db:provision-roles`, never by a migration.
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'ipostat_owner') THEN
    CREATE ROLE ipostat_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'ipostat_api') THEN
    CREATE ROLE ipostat_api NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'ipostat_loader') THEN
    CREATE ROLE ipostat_loader NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
  END IF;
END
$$;

CREATE SCHEMA IF NOT EXISTS ipostat_read;
COMMENT ON SCHEMA ipostat_read IS
  'Read-only views over ipostat that apply the display-rights gate. The API role can use nothing else.';
COMMENT ON SCHEMA ipostat IS
  'IPO STAT application schema: research domain tables (A08). Written by the ingestion worker only.';

-- ---------------------------------------------------------------------------
-- Sources and the rights gate
-- ---------------------------------------------------------------------------
CREATE TABLE ipostat.source (
  source_id text PRIMARY KEY CHECK (source_id ~ '^src_[a-z0-9_]{1,40}$'),
  kind text NOT NULL CHECK (kind IN ('synthetic', 'provider')),
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 100),
  attribution_url text NOT NULL CHECK (attribution_url ~ '^https://[^ ]{1,255}$'),
  attribution_note text CHECK (attribution_note IS NULL OR char_length(attribution_note) <= 300),
  -- Whether IPO STAT may write this source's data to its own database.
  storage_status text NOT NULL DEFAULT 'not_established'
    CHECK (storage_status IN ('permitted', 'not_established')),
  -- Whether stored data of this source may be served to users.
  display_status text NOT NULL DEFAULT 'not_established'
    CHECK (display_status IN ('permitted', 'not_established')),
  -- Lower number wins when several permitted sources hold the same fact.
  priority integer NOT NULL DEFAULT 100 CHECK (priority BETWEEN 1 AND 1000),
  -- Where the permission is recorded (contract, written confirmation, owner decision).
  permission_ref text CHECK (permission_ref IS NULL OR char_length(permission_ref) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT source_display_needs_storage CHECK (display_status = 'not_established' OR storage_status = 'permitted'),
  CONSTRAINT source_permission_needs_reference CHECK (
    (storage_status = 'not_established' AND display_status = 'not_established') OR permission_ref IS NOT NULL
  )
);

COMMENT ON TABLE ipostat.source IS
  'Data sources. A provider source starts as not_established and is flipped only by the owner, after written permission.';

INSERT INTO ipostat.source (source_id, kind, display_name, attribution_url, attribution_note,
                            storage_status, display_status, priority, permission_ref)
VALUES
  ('src_synthetic_demo', 'synthetic',
   'IPO STAT synthetic demonstration dataset',
   'https://example.com/ipostat-synthetic-demo',
   'Fictional companies and invented figures for demonstration. Not real IPOs and not investment information.',
   'permitted', 'permitted', 900,
   'Authored by IPO STAT; contains no third-party data (A08).'),
  ('src_apify_india_ipo_tracker', 'provider',
   'India IPO Tracker (Apify actor data_daemon/india-ipo-tracker)',
   'https://apify.com/data_daemon/india-ipo-tracker',
   'Collected by an Apify actor from InvestorGain; storage and display permission not yet established.',
   'not_established', 'not_established', 100, NULL),
  ('src_ipoguru', 'provider',
   'IPO Guru',
   'https://www.ipoguru.in',
   'Written storage and retention permission not yet received.',
   'not_established', 'not_established', 50, NULL);

-- ---------------------------------------------------------------------------
-- Fields
-- ---------------------------------------------------------------------------
CREATE TABLE ipostat.field_definition (
  field_id text PRIMARY KEY CHECK (field_id ~ '^[a-z_]{1,30}[.][a-z_]{1,30}$'),
  value_kind text NOT NULL CHECK (value_kind IN ('paise', 'count', 'number', 'date', 'text')),
  signed boolean NOT NULL DEFAULT false,
  series boolean NOT NULL DEFAULT false,
  description text NOT NULL
);

INSERT INTO ipostat.field_definition (field_id, value_kind, signed, series, description) VALUES
  ('lifecycle.status', 'text', false, false, 'Provider-asserted status: upcoming, open, closed or listed'),
  ('schedule.open_date', 'date', false, false, 'Bidding opens (IST date)'),
  ('schedule.close_date', 'date', false, false, 'Bidding closes (IST date)'),
  ('schedule.allotment_date', 'date', false, false, 'Basis of allotment (IST date)'),
  ('schedule.listing_date', 'date', false, false, 'Expected or actual listing (IST date)'),
  ('price_band.low', 'paise', false, false, 'Price band lower bound per share'),
  ('price_band.high', 'paise', false, false, 'Price band upper bound per share'),
  ('issue.price', 'paise', false, false, 'Issue (cap) price per share'),
  ('issue.min_investment', 'paise', false, false, 'Minimum application amount'),
  ('lot.shares', 'count', false, false, 'Shares per lot'),
  ('issue.size_crore', 'number', false, false, 'Issue size in crore rupees'),
  ('gmp.value', 'paise', true, true, 'Grey market premium per share; series key is the IST date of the reading'),
  ('gmp.percent', 'number', true, true, 'Grey market premium as a percentage of the issue price'),
  ('subscription.total_times', 'number', false, false, 'Overall subscription multiple'),
  ('subscription.times', 'number', false, false, 'Subscription multiple; dimension key is the investor category'),
  ('listing.price', 'paise', false, false, 'Listing price per share'),
  ('listing.gain_percent', 'number', true, false, 'Listing gain against the issue price'),
  ('ref.exchanges', 'text', false, false, 'Exchanges the issue lists on'),
  ('ref.nse_symbol', 'text', false, false, 'NSE trading symbol'),
  ('ref.bse_scrip_code', 'text', false, false, 'BSE scrip code'),
  ('ref.source_url', 'text', false, false, 'Provider page for this IPO');

-- ---------------------------------------------------------------------------
-- Canonical IPOs and provider mappings
-- ---------------------------------------------------------------------------
CREATE TABLE ipostat.ipo (
  ipo_id text PRIMARY KEY CHECK (ipo_id ~ '^ipo_[a-z2-7]{20}$'),
  board text NOT NULL CHECK (board IN ('mainboard', 'sme')),
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 200),
  -- Normalized name used to recognise the same IPO across providers.
  name_key text NOT NULL CHECK (char_length(name_key) BETWEEN 1 AND 200),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ipo_board_name_key_idx ON ipostat.ipo (board, name_key);

CREATE TABLE ipostat.sync_run (
  sync_run_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source_id text NOT NULL REFERENCES ipostat.source (source_id),
  -- One run per source per slot: the daily execution guard.
  slot_key text NOT NULL CHECK (char_length(slot_key) BETWEEN 1 AND 100),
  trigger text NOT NULL CHECK (trigger IN ('manual', 'scheduled')),
  status text NOT NULL CHECK (status IN ('requested', 'started', 'succeeded', 'failed', 'uncertain', 'skipped')),
  requested_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz,
  provider_run_id text CHECK (provider_run_id IS NULL OR char_length(provider_run_id) <= 200),
  provider_dataset_id text CHECK (provider_dataset_id IS NULL OR char_length(provider_dataset_id) <= 200),
  max_charge_usd numeric(10, 4) CHECK (max_charge_usd IS NULL OR max_charge_usd >= 0),
  charged_usd numeric(10, 6) CHECK (charged_usd IS NULL OR charged_usd >= 0),
  records_received integer CHECK (records_received IS NULL OR records_received >= 0),
  records_quarantined integer CHECK (records_quarantined IS NULL OR records_quarantined >= 0),
  observations_written integer CHECK (observations_written IS NULL OR observations_written >= 0),
  observations_unchanged integer CHECK (observations_unchanged IS NULL OR observations_unchanged >= 0),
  -- A fixed reason code, never provider text, a URL or a credential.
  error_class text CHECK (error_class IS NULL OR error_class ~ '^[a-z0-9_-]{1,60}$'),
  CONSTRAINT sync_run_slot_unique UNIQUE (source_id, slot_key)
);
CREATE INDEX sync_run_source_requested_idx ON ipostat.sync_run (source_id, requested_at DESC);

CREATE TABLE ipostat.ingest_batch (
  batch_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sync_run_id bigint NOT NULL REFERENCES ipostat.sync_run (sync_run_id),
  source_id text NOT NULL REFERENCES ipostat.source (source_id),
  -- SHA-256 of the canonical collected records: replaying the same dataset is a no-op.
  batch_key text NOT NULL CHECK (batch_key ~ '^[0-9a-f]{64}$'),
  -- When the provider data was fetched (the observation time for absence of a value).
  collected_at timestamptz NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  records_seen integer NOT NULL CHECK (records_seen >= 0),
  records_quarantined integer NOT NULL DEFAULT 0 CHECK (records_quarantined >= 0),
  observations_written integer NOT NULL DEFAULT 0 CHECK (observations_written >= 0),
  observations_unchanged integer NOT NULL DEFAULT 0 CHECK (observations_unchanged >= 0),
  CONSTRAINT ingest_batch_key_unique UNIQUE (batch_key)
);
CREATE INDEX ingest_batch_source_collected_idx ON ipostat.ingest_batch (source_id, collected_at DESC);

CREATE TABLE ipostat.ipo_provider_ref (
  source_id text NOT NULL REFERENCES ipostat.source (source_id),
  provider_ref text NOT NULL CHECK (char_length(provider_ref) BETWEEN 1 AND 200),
  ipo_id text NOT NULL REFERENCES ipostat.ipo (ipo_id),
  first_batch_id bigint NOT NULL REFERENCES ipostat.ingest_batch (batch_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source_id, provider_ref)
);
CREATE INDEX ipo_provider_ref_ipo_idx ON ipostat.ipo_provider_ref (ipo_id);

-- ---------------------------------------------------------------------------
-- Observations: append-only, one row per revision of one atomic fact.
-- ---------------------------------------------------------------------------
CREATE TABLE ipostat.observation (
  observation_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ipo_id text NOT NULL REFERENCES ipostat.ipo (ipo_id),
  field_id text NOT NULL REFERENCES ipostat.field_definition (field_id),
  -- Category for subscription; empty otherwise.
  dimension_key text NOT NULL DEFAULT '' CHECK (char_length(dimension_key) <= 40),
  -- IST date of the reading for series fields (GMP); empty otherwise.
  series_key text NOT NULL DEFAULT '' CHECK (char_length(series_key) <= 40),
  source_id text NOT NULL REFERENCES ipostat.source (source_id),
  revision_no integer NOT NULL CHECK (revision_no >= 1),
  -- available: a value is present. unavailable: the source was asked and had no value.
  -- Zero is a value; unavailable is never stored as zero.
  state text NOT NULL CHECK (state IN ('available', 'unavailable')),
  value_int bigint,
  value_num numeric,
  value_date date,
  value_text text CHECK (value_text IS NULL OR char_length(value_text) <= 500),
  -- When the source says the value was observed; NULL if it does not say.
  observed_at timestamptz,
  batch_id bigint NOT NULL REFERENCES ipostat.ingest_batch (batch_id),
  -- SHA-256 over state and value, so an unchanged re-report is detected exactly.
  value_hash bytea NOT NULL CHECK (octet_length(value_hash) = 32),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT observation_identity_unique
    UNIQUE (ipo_id, field_id, dimension_key, series_key, source_id, revision_no),
  CONSTRAINT observation_value_matches_state CHECK (
    num_nonnulls(value_int, value_num, value_date, value_text) = CASE WHEN state = 'available' THEN 1 ELSE 0 END
  )
);
CREATE INDEX observation_batch_idx ON ipostat.observation (batch_id);
CREATE INDEX observation_field_series_idx ON ipostat.observation (field_id, series_key);

CREATE TABLE ipostat.observation_confirmation (
  observation_id bigint NOT NULL REFERENCES ipostat.observation (observation_id),
  batch_id bigint NOT NULL REFERENCES ipostat.ingest_batch (batch_id),
  confirmed_at timestamptz NOT NULL,
  PRIMARY KEY (observation_id, batch_id)
);
CREATE INDEX observation_confirmation_batch_idx ON ipostat.observation_confirmation (batch_id);

CREATE TABLE ipostat.quarantine_record (
  quarantine_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sync_run_id bigint NOT NULL REFERENCES ipostat.sync_run (sync_run_id),
  provider_ref text CHECK (provider_ref IS NULL OR char_length(provider_ref) <= 200),
  -- Issue codes only: no provider text is stored.
  issue_codes text NOT NULL CHECK (char_length(issue_codes) BETWEEN 1 AND 500),
  recorded_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ipostat.provider_usage (
  usage_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source_id text NOT NULL REFERENCES ipostat.source (source_id),
  sync_run_id bigint NOT NULL REFERENCES ipostat.sync_run (sync_run_id),
  period_month text NOT NULL CHECK (period_month ~ '^[0-9]{4}-[0-9]{2}$'),
  -- reservation: the most a run may cost, taken before it starts.
  -- actual: what the provider reported afterwards.
  kind text NOT NULL CHECK (kind IN ('reservation', 'actual')),
  amount_usd numeric(10, 6) NOT NULL CHECK (amount_usd >= 0),
  rows_charged integer CHECK (rows_charged IS NULL OR rows_charged >= 0),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT provider_usage_run_kind_unique UNIQUE (sync_run_id, kind)
);
CREATE INDEX provider_usage_source_month_idx ON ipostat.provider_usage (source_id, period_month);

-- ---------------------------------------------------------------------------
-- Integrity functions. Not SECURITY DEFINER; search_path pinned.
-- ---------------------------------------------------------------------------
CREATE FUNCTION ipostat.check_observation_value() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  k text;
  s boolean;
BEGIN
  SELECT value_kind, signed INTO k, s FROM ipostat.field_definition WHERE field_id = NEW.field_id;
  IF NEW.state = 'available' THEN
    IF NOT (
      (k = 'paise' AND NEW.value_int IS NOT NULL)
      OR (k = 'count' AND NEW.value_int IS NOT NULL)
      OR (k = 'number' AND NEW.value_num IS NOT NULL)
      OR (k = 'date' AND NEW.value_date IS NOT NULL)
      OR (k = 'text' AND NEW.value_text IS NOT NULL)
    ) THEN
      RAISE EXCEPTION 'observation value does not match the field kind' USING ERRCODE = '23514';
    END IF;
    IF NOT s AND ((NEW.value_int IS NOT NULL AND NEW.value_int < 0) OR (NEW.value_num IS NOT NULL AND NEW.value_num < 0)) THEN
      RAISE EXCEPTION 'negative value for an unsigned field' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER observation_value_check
  BEFORE INSERT ON ipostat.observation
  FOR EACH ROW EXECUTE FUNCTION ipostat.check_observation_value();

CREATE FUNCTION ipostat.reject_history_change() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'observation history is append-only' USING ERRCODE = '42501';
END
$$;

CREATE TRIGGER observation_append_only
  BEFORE UPDATE OR DELETE ON ipostat.observation
  FOR EACH ROW EXECUTE FUNCTION ipostat.reject_history_change();
CREATE TRIGGER observation_no_truncate
  BEFORE TRUNCATE ON ipostat.observation
  FOR EACH STATEMENT EXECUTE FUNCTION ipostat.reject_history_change();
CREATE TRIGGER observation_confirmation_append_only
  BEFORE UPDATE OR DELETE ON ipostat.observation_confirmation
  FOR EACH ROW EXECUTE FUNCTION ipostat.reject_history_change();
CREATE TRIGGER observation_confirmation_no_truncate
  BEFORE TRUNCATE ON ipostat.observation_confirmation
  FOR EACH STATEMENT EXECUTE FUNCTION ipostat.reject_history_change();

-- ---------------------------------------------------------------------------
-- Read views: the only objects the API role can use. Each applies the display
-- gate, so nothing from a source without display permission can be served.
-- ---------------------------------------------------------------------------
CREATE VIEW ipostat_read.source WITH (security_barrier = true) AS
SELECT source_id, display_name, attribution_url, attribution_note, priority
FROM ipostat.source
WHERE display_status = 'permitted';

CREATE VIEW ipostat_read.ipo WITH (security_barrier = true) AS
SELECT i.ipo_id, i.board, i.display_name, r.source_id, r.provider_ref
FROM ipostat.ipo i
JOIN LATERAL (
  SELECT pr.source_id, pr.provider_ref
  FROM ipostat.ipo_provider_ref pr
  JOIN ipostat.source s ON s.source_id = pr.source_id AND s.display_status = 'permitted'
  WHERE pr.ipo_id = i.ipo_id
  ORDER BY s.priority, pr.source_id
  LIMIT 1
) r ON true;

CREATE VIEW ipostat_read.observation_current WITH (security_barrier = true) AS
SELECT best.ipo_id, best.field_id, best.dimension_key, best.series_key, best.source_id,
       best.revision_no, best.state, best.value_int, best.value_num, best.value_date, best.value_text,
       best.observed_at, b.collected_at,
       GREATEST(b.collected_at, COALESCE(c.last_confirmed_at, b.collected_at)) AS last_confirmed_at
FROM (
  SELECT DISTINCT ON (h.ipo_id, h.field_id, h.dimension_key, h.series_key) h.*
  FROM (
    SELECT DISTINCT ON (o.ipo_id, o.field_id, o.dimension_key, o.series_key, o.source_id) o.*
    FROM ipostat.observation o
    ORDER BY o.ipo_id, o.field_id, o.dimension_key, o.series_key, o.source_id, o.revision_no DESC
  ) h
  JOIN ipostat.source s ON s.source_id = h.source_id AND s.display_status = 'permitted'
  ORDER BY h.ipo_id, h.field_id, h.dimension_key, h.series_key, s.priority, h.source_id
) best
JOIN ipostat.ingest_batch b ON b.batch_id = best.batch_id
LEFT JOIN LATERAL (
  SELECT max(oc.confirmed_at) AS last_confirmed_at
  FROM ipostat.observation_confirmation oc
  WHERE oc.observation_id = best.observation_id
) c ON true;

CREATE VIEW ipostat_read.observation_history WITH (security_barrier = true) AS
SELECT o.observation_id, o.ipo_id, o.field_id, o.dimension_key, o.series_key, o.source_id,
       o.revision_no, o.state, o.value_int, o.value_num, o.value_date, o.value_text,
       o.observed_at, o.recorded_at, b.collected_at
FROM ipostat.observation o
JOIN ipostat.source s ON s.source_id = o.source_id AND s.display_status = 'permitted'
JOIN ipostat.ingest_batch b ON b.batch_id = o.batch_id;

CREATE VIEW ipostat_read.last_sync WITH (security_barrier = true) AS
SELECT s.source_id,
       max(b.collected_at) AS collected_at,
       (array_agg(b.records_quarantined ORDER BY b.collected_at DESC))[1] AS records_quarantined
FROM ipostat.source s
JOIN ipostat.ingest_batch b ON b.source_id = s.source_id
WHERE s.display_status = 'permitted'
GROUP BY s.source_id;

-- ---------------------------------------------------------------------------
-- Ownership and privileges
-- ---------------------------------------------------------------------------
ALTER SCHEMA ipostat OWNER TO ipostat_owner;
ALTER SCHEMA ipostat_read OWNER TO ipostat_owner;

ALTER TABLE ipostat.source OWNER TO ipostat_owner;
ALTER TABLE ipostat.field_definition OWNER TO ipostat_owner;
ALTER TABLE ipostat.ipo OWNER TO ipostat_owner;
ALTER TABLE ipostat.sync_run OWNER TO ipostat_owner;
ALTER TABLE ipostat.ingest_batch OWNER TO ipostat_owner;
ALTER TABLE ipostat.ipo_provider_ref OWNER TO ipostat_owner;
ALTER TABLE ipostat.observation OWNER TO ipostat_owner;
ALTER TABLE ipostat.observation_confirmation OWNER TO ipostat_owner;
ALTER TABLE ipostat.quarantine_record OWNER TO ipostat_owner;
ALTER TABLE ipostat.provider_usage OWNER TO ipostat_owner;
ALTER FUNCTION ipostat.check_observation_value() OWNER TO ipostat_owner;
ALTER FUNCTION ipostat.reject_history_change() OWNER TO ipostat_owner;
ALTER VIEW ipostat_read.source OWNER TO ipostat_owner;
ALTER VIEW ipostat_read.ipo OWNER TO ipostat_owner;
ALTER VIEW ipostat_read.observation_current OWNER TO ipostat_owner;
ALTER VIEW ipostat_read.observation_history OWNER TO ipostat_owner;
ALTER VIEW ipostat_read.last_sync OWNER TO ipostat_owner;

REVOKE ALL ON SCHEMA ipostat FROM PUBLIC;
REVOKE ALL ON SCHEMA ipostat_read FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA ipostat FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA ipostat_read FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA ipostat FROM PUBLIC;

-- API: read views only. No base table, no write, no function.
GRANT USAGE ON SCHEMA ipostat_read TO ipostat_api;
GRANT SELECT ON ipostat_read.source, ipostat_read.ipo, ipostat_read.observation_current,
                ipostat_read.observation_history, ipostat_read.last_sync TO ipostat_api;

-- Loader (ingestion worker): reads what it needs to match and detect change,
-- inserts new rows, updates only sync_run. It cannot change a source's rights,
-- and it cannot update or delete an observation.
GRANT USAGE ON SCHEMA ipostat TO ipostat_loader;
GRANT SELECT ON ipostat.source, ipostat.field_definition, ipostat.ipo, ipostat.ipo_provider_ref,
                ipostat.observation, ipostat.observation_confirmation, ipostat.sync_run,
                ipostat.ingest_batch, ipostat.provider_usage TO ipostat_loader;
GRANT INSERT ON ipostat.ipo, ipostat.ipo_provider_ref, ipostat.observation,
                ipostat.observation_confirmation, ipostat.sync_run, ipostat.ingest_batch,
                ipostat.quarantine_record, ipostat.provider_usage TO ipostat_loader;
GRANT UPDATE ON ipostat.sync_run TO ipostat_loader;
GRANT UPDATE (observations_written, observations_unchanged, records_quarantined) ON ipostat.ingest_batch TO ipostat_loader;
