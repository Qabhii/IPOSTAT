-- 0003_source_isolation (Approval A09)
--
-- Keeps synthetic demonstration records and real provider records apart:
-- once any provider source has display permission AND stored data, synthetic
-- sources stop being displayable. The API therefore never mixes invented
-- figures with real ones, and synthetic values can never stand in for a real
-- field that a provider did not supply.
--
-- ipostat.displayable_source is the single definition; every ipostat_read
-- view joins it instead of testing display_status directly.

CREATE VIEW ipostat.displayable_source WITH (security_barrier = true) AS
SELECT s.source_id, s.display_name, s.attribution_url, s.attribution_note, s.priority
FROM ipostat.source s
WHERE s.display_status = 'permitted'
  AND (
    s.kind = 'provider'
    OR NOT EXISTS (
      SELECT 1
      FROM ipostat.source p
      JOIN ipostat.ingest_batch b ON b.source_id = p.source_id
      WHERE p.kind = 'provider' AND p.display_status = 'permitted'
    )
  );

ALTER VIEW ipostat.displayable_source OWNER TO ipostat_owner;
REVOKE ALL ON ipostat.displayable_source FROM PUBLIC;

CREATE OR REPLACE VIEW ipostat_read.source WITH (security_barrier = true) AS
SELECT source_id, display_name, attribution_url, attribution_note, priority
FROM ipostat.displayable_source;

CREATE OR REPLACE VIEW ipostat_read.ipo WITH (security_barrier = true) AS
SELECT i.ipo_id, i.board, i.display_name, r.source_id, r.provider_ref
FROM ipostat.ipo i
JOIN LATERAL (
  SELECT pr.source_id, pr.provider_ref
  FROM ipostat.ipo_provider_ref pr
  JOIN ipostat.displayable_source s ON s.source_id = pr.source_id
  WHERE pr.ipo_id = i.ipo_id
  ORDER BY s.priority, pr.source_id
  LIMIT 1
) r ON true;

CREATE OR REPLACE VIEW ipostat_read.observation_current WITH (security_barrier = true) AS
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
  JOIN ipostat.displayable_source s ON s.source_id = h.source_id
  ORDER BY h.ipo_id, h.field_id, h.dimension_key, h.series_key, s.priority, h.source_id
) best
JOIN ipostat.ingest_batch b ON b.batch_id = best.batch_id
LEFT JOIN LATERAL (
  SELECT max(oc.confirmed_at) AS last_confirmed_at
  FROM ipostat.observation_confirmation oc
  WHERE oc.observation_id = best.observation_id
) c ON true;

CREATE OR REPLACE VIEW ipostat_read.observation_history WITH (security_barrier = true) AS
SELECT o.observation_id, o.ipo_id, o.field_id, o.dimension_key, o.series_key, o.source_id,
       o.revision_no, o.state, o.value_int, o.value_num, o.value_date, o.value_text,
       o.observed_at, o.recorded_at, b.collected_at
FROM ipostat.observation o
JOIN ipostat.displayable_source s ON s.source_id = o.source_id
JOIN ipostat.ingest_batch b ON b.batch_id = o.batch_id;

CREATE OR REPLACE VIEW ipostat_read.last_sync WITH (security_barrier = true) AS
SELECT s.source_id,
       max(b.collected_at) AS collected_at,
       (array_agg(b.records_quarantined ORDER BY b.collected_at DESC))[1] AS records_quarantined
FROM ipostat.displayable_source s
JOIN ipostat.ingest_batch b ON b.source_id = s.source_id
GROUP BY s.source_id;
