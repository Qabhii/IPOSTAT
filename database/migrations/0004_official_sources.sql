-- 0004_official_sources (IPOSTAT V2 Phase 01, owner instruction 2026-12-24)
--
-- Moves the domain from GMP providers to official sources:
--   * company: one row per issuer, shared by its IPO and its filings;
--   * official_document / document_file: DRHP, RHP, prospectus and addenda as
--     official links, with content-addressed stored versions where a copy is held;
--   * ingest_checkpoint: resumable collection, one row per source and stream;
--   * per-fact citation (source_url, source_locator) on observations;
--   * confirmed events (event.*) kept apart from scheduled dates (schedule.*);
--   * the recorded rights position of each official source.
-- Synthetic records stop being displayable. Existing tables are extended, not
-- replaced. Listed-security identifiers and closing prices are observations.
--
-- The runner wraps this file in one transaction; do not add BEGIN or COMMIT.
-- Restrictive format: ASCII only, no backslash.

-- ---------------------------------------------------------------------------
-- Sources
-- ---------------------------------------------------------------------------
ALTER TABLE ipostat.source DROP CONSTRAINT source_kind_check;
ALTER TABLE ipostat.source ADD CONSTRAINT source_kind_check CHECK (kind IN ('synthetic', 'provider', 'official'));
ALTER TABLE ipostat.source
  ADD COLUMN acquisition_mode text NOT NULL DEFAULT 'none'
    CHECK (acquisition_mode IN ('automated', 'manual', 'none')),
  -- Whether copies of this source's document files may be fetched and kept.
  ADD COLUMN file_storage_status text NOT NULL DEFAULT 'not_established'
    CHECK (file_storage_status IN ('permitted', 'not_established')),
  ADD COLUMN rights_note text CHECK (rights_note IS NULL OR char_length(rights_note) <= 600);

UPDATE ipostat.source
SET storage_status = 'not_established', display_status = 'not_established',
    rights_note = 'Automated tests only since Phase 01. Not displayable in the application.'
WHERE source_id = 'src_synthetic_demo';

UPDATE ipostat.source
SET rights_note = 'Decommissioned in Phase 01: grey market premium is no longer collected or shown.'
WHERE source_id IN ('src_apify_india_ipo_tracker', 'src_ipoguru');

INSERT INTO ipostat.source (source_id, kind, display_name, attribution_url, attribution_note,
                            storage_status, display_status, priority, permission_ref, acquisition_mode, rights_note)
VALUES
  ('src_official_documents', 'official',
   'Official offer documents',
   'https://www.sebi.gov.in/filings/public-issues.html',
   'Facts read from offer documents published by SEBI, each with a link to its document.',
   'permitted', 'permitted', 10,
   'Owner Phase 01 instruction 2026-12-24, sections 7 and 8 (controlled manual import). Local development use.',
   'manual',
   'Facts are transcribed with a citation; no document text is reproduced. SEBI asks for emailed permission before its material is reproduced: obtain it, and legal confirmation, before any public launch.'),
  ('src_sebi_filings', 'official',
   'SEBI public issue filings',
   'https://www.sebi.gov.in/filings/public-issues.html',
   'Filing titles, dates and links from the SEBI public issue lists.',
   'permitted', 'permitted', 20,
   'SEBI website policy, Linking Policy: direct links need no prior permission (read 2026-12-24).',
   'automated',
   'Scope: filing title, date and direct link only. robots.txt allows the pages. The paging endpoint refused an automated request on 2026-12-24 and is not used. Copies of files are not permitted without emailed permission.'),
  ('src_nse', 'official',
   'National Stock Exchange of India',
   'https://www.nseindia.com/',
   NULL, 'not_established', 'not_established', 30, NULL, 'none',
   'Terms of use prohibit systematic or automated data collection; non-browser clients are refused. Needs an NSE data agreement or written consent.'),
  ('src_bse', 'official',
   'BSE and BSE SME',
   'https://www.bseindia.com/',
   NULL, 'not_established', 'not_established', 31, NULL, 'none',
   'Website policy prohibits automated collection and redistribution without written consent; bseindia.com refuses automated clients. Needs a BSE data agreement or written consent.');

-- ---------------------------------------------------------------------------
-- Fields
-- ---------------------------------------------------------------------------
INSERT INTO ipostat.field_definition (field_id, value_kind, signed, series, description) VALUES
  ('event.opened_date', 'date', false, false, 'Bidding opened, as stated after the event (IST date)'),
  ('event.closed_date', 'date', false, false, 'Bidding closed, as stated after the event (IST date)'),
  ('event.allotted_date', 'date', false, false, 'Basis of allotment finalized, as stated after the event (IST date)'),
  ('event.listed_date', 'date', false, false, 'Trading began, as stated after the event (IST date)'),
  ('schedule.refund_date', 'date', false, false, 'Refunds initiated (scheduled, IST date)'),
  ('schedule.demat_credit_date', 'date', false, false, 'Credit of shares to demat accounts (scheduled, IST date)'),
  ('issue.face_value', 'paise', false, false, 'Face value per share'),
  ('issue.sale_type', 'text', false, false, 'Fresh issue, offer for sale, or both'),
  ('ref.isin', 'text', false, false, 'ISIN of the equity share'),
  ('market.close_price', 'paise', false, true, 'Official closing price per share; series key is the trading date');

-- ---------------------------------------------------------------------------
-- Companies
-- ---------------------------------------------------------------------------
CREATE TABLE ipostat.company (
  company_id text PRIMARY KEY CHECK (company_id ~ '^cmp_[a-z2-7]{20}$'),
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 200),
  name_key text NOT NULL UNIQUE CHECK (char_length(name_key) BETWEEN 1 AND 200),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- A second spelling of the same issuer (a former name, or a typing error in a filing title).
CREATE TABLE ipostat.company_alias (
  name_key text PRIMARY KEY CHECK (char_length(name_key) BETWEEN 1 AND 200),
  company_id text NOT NULL REFERENCES ipostat.company (company_id),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE ipostat.ipo ADD COLUMN company_id text REFERENCES ipostat.company (company_id);
CREATE INDEX ipo_company_idx ON ipostat.ipo (company_id);

-- ---------------------------------------------------------------------------
-- Citations on observations
-- ---------------------------------------------------------------------------
ALTER TABLE ipostat.observation
  ADD COLUMN source_url text CHECK (source_url IS NULL OR (source_url ~ '^https://[^ ]+$' AND char_length(source_url) <= 1000)),
  ADD COLUMN source_locator text CHECK (source_locator IS NULL OR char_length(source_locator) <= 200);

-- ---------------------------------------------------------------------------
-- Official documents
-- ---------------------------------------------------------------------------
CREATE TABLE ipostat.official_document (
  document_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source_id text NOT NULL REFERENCES ipostat.source (source_id),
  company_id text NOT NULL REFERENCES ipostat.company (company_id),
  doc_type text NOT NULL CHECK (doc_type IN (
    'drhp', 'udrhp', 'drhp_addendum', 'draft_abridged_prospectus',
    'rhp', 'rhp_addendum', 'abridged_prospectus',
    'prospectus', 'prospectus_addendum', 'other')),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 300),
  source_url text NOT NULL CHECK (source_url ~ '^https://[^ ]+$' AND char_length(source_url) <= 1000),
  filed_on date,
  first_run_id bigint NOT NULL REFERENCES ipostat.sync_run (sync_run_id),
  first_seen_at timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL,
  CONSTRAINT official_document_url_unique UNIQUE (source_id, source_url),
  CONSTRAINT official_document_seen_order CHECK (last_seen_at >= first_seen_at)
);
CREATE INDEX official_document_company_idx ON ipostat.official_document (company_id, doc_type, filed_on);
CREATE INDEX official_document_filed_idx ON ipostat.official_document (filed_on DESC);

-- Stored copies. Content-addressed; a changed file at the same link is a new version.
CREATE TABLE ipostat.document_file (
  document_id bigint NOT NULL REFERENCES ipostat.official_document (document_id),
  version_no integer NOT NULL CHECK (version_no >= 1),
  content_sha256 text NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
  byte_size bigint NOT NULL CHECK (byte_size > 0),
  storage_path text NOT NULL CHECK (storage_path ~ '^[0-9a-f]{2}/[0-9a-f]{64}[.]pdf$'),
  acquired_by text NOT NULL CHECK (acquired_by IN ('manual_import', 'download')),
  acquired_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (document_id, version_no),
  CONSTRAINT document_file_content_unique UNIQUE (document_id, content_sha256)
);
CREATE TRIGGER document_file_append_only
  BEFORE UPDATE OR DELETE ON ipostat.document_file
  FOR EACH ROW EXECUTE FUNCTION ipostat.reject_history_change();

-- One row per stream of a source: which collection cycle last completed it.
CREATE TABLE ipostat.ingest_checkpoint (
  source_id text NOT NULL REFERENCES ipostat.source (source_id),
  stream text NOT NULL CHECK (stream ~ '^[a-z0-9_-]{1,60}$'),
  cycle_key text NOT NULL CHECK (char_length(cycle_key) BETWEEN 1 AND 100),
  sync_run_id bigint NOT NULL REFERENCES ipostat.sync_run (sync_run_id),
  completed_at timestamptz NOT NULL,
  PRIMARY KEY (source_id, stream)
);

-- ---------------------------------------------------------------------------
-- Read views
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW ipostat.displayable_source WITH (security_barrier = true) AS
SELECT s.source_id, s.display_name, s.attribution_url, s.attribution_note, s.priority
FROM ipostat.source s
WHERE s.display_status = 'permitted'
  AND (
    s.kind <> 'synthetic'
    OR NOT EXISTS (
      SELECT 1
      FROM ipostat.source p
      JOIN ipostat.sync_run r ON r.source_id = p.source_id AND r.status = 'succeeded'
      WHERE p.kind <> 'synthetic' AND p.display_status = 'permitted'
    )
  );

CREATE OR REPLACE VIEW ipostat_read.observation_current WITH (security_barrier = true) AS
SELECT best.ipo_id, best.field_id, best.dimension_key, best.series_key, best.source_id,
       best.revision_no, best.state, best.value_int, best.value_num, best.value_date, best.value_text,
       best.observed_at, b.collected_at,
       GREATEST(b.collected_at, COALESCE(c.last_confirmed_at, b.collected_at)) AS last_confirmed_at,
       best.source_url, best.source_locator
FROM (
  SELECT DISTINCT ON (h.ipo_id, h.field_id, h.dimension_key, h.series_key) h.*
  FROM (
    SELECT DISTINCT ON (o.ipo_id, o.field_id, o.dimension_key, o.series_key, o.source_id) o.*
    FROM ipostat.observation o
    ORDER BY o.ipo_id, o.field_id, o.dimension_key, o.series_key, o.source_id, o.revision_no DESC
  ) h
  JOIN ipostat.displayable_source s ON s.source_id = h.source_id
  ORDER BY h.ipo_id, h.field_id, h.dimension_key, h.series_key, s.priority, h.source_id
) best
JOIN ipostat.ingest_batch b ON b.batch_id = best.batch_id
LEFT JOIN LATERAL (
  SELECT max(oc.confirmed_at) AS last_confirmed_at
  FROM ipostat.observation_confirmation oc
  WHERE oc.observation_id = best.observation_id
) c ON true;

-- Every filing, with its issuer, its IPO when one exists, and its place in the
-- issuer's sequence of that document type (1 = first filed).
CREATE VIEW ipostat_read.official_document WITH (security_barrier = true) AS
SELECT d.document_id, d.source_id, s.display_name AS source_name, d.company_id,
       c.display_name AS company_name, i.ipo_id, d.doc_type, d.title, d.source_url, d.filed_on,
       d.first_seen_at, d.last_seen_at,
       row_number() OVER (PARTITION BY d.company_id, d.doc_type ORDER BY d.filed_on, d.document_id)::integer AS version_no,
       CASE WHEN f.document_id IS NULL THEN 'linked' ELSE 'stored' END AS acquisition_status,
       f.version_no AS file_version_no, f.byte_size, f.content_sha256
FROM ipostat.official_document d
JOIN ipostat.displayable_source s ON s.source_id = d.source_id
JOIN ipostat.company c ON c.company_id = d.company_id
LEFT JOIN LATERAL (
  SELECT x.ipo_id FROM ipostat.ipo x WHERE x.company_id = d.company_id ORDER BY x.created_at DESC, x.ipo_id LIMIT 1
) i ON true
LEFT JOIN LATERAL (
  SELECT y.* FROM ipostat.document_file y WHERE y.document_id = d.document_id ORDER BY y.version_no DESC LIMIT 1
) f ON true;

-- When each displayable source last completed a collection, whatever happened since.
CREATE VIEW ipostat_read.source_freshness WITH (security_barrier = true) AS
SELECT s.source_id,
       max(r.finished_at) FILTER (WHERE r.status = 'succeeded') AS last_success_at,
       (array_agg(r.status ORDER BY r.requested_at DESC))[1] AS last_status
FROM ipostat.displayable_source s
JOIN ipostat.sync_run r ON r.source_id = s.source_id
GROUP BY s.source_id;

-- ---------------------------------------------------------------------------
-- Ownership and privileges
-- ---------------------------------------------------------------------------
ALTER TABLE ipostat.company OWNER TO ipostat_owner;
ALTER TABLE ipostat.company_alias OWNER TO ipostat_owner;
ALTER TABLE ipostat.official_document OWNER TO ipostat_owner;
ALTER TABLE ipostat.document_file OWNER TO ipostat_owner;
ALTER TABLE ipostat.ingest_checkpoint OWNER TO ipostat_owner;
ALTER VIEW ipostat_read.official_document OWNER TO ipostat_owner;
ALTER VIEW ipostat_read.source_freshness OWNER TO ipostat_owner;

REVOKE ALL ON ALL TABLES IN SCHEMA ipostat FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA ipostat_read FROM PUBLIC;

GRANT SELECT ON ipostat_read.official_document, ipostat_read.source_freshness TO ipostat_api;

GRANT SELECT, INSERT ON ipostat.company, ipostat.company_alias, ipostat.official_document,
                        ipostat.document_file, ipostat.ingest_checkpoint TO ipostat_loader;
GRANT UPDATE (last_seen_at, company_id) ON ipostat.official_document TO ipostat_loader;
GRANT UPDATE (cycle_key, sync_run_id, completed_at) ON ipostat.ingest_checkpoint TO ipostat_loader;
GRANT UPDATE (company_id) ON ipostat.ipo TO ipostat_loader;
