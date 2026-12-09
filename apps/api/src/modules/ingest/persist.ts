/**
 * Transactional persistence of one collected batch (A08).
 *
 * Properties:
 *   - all-or-nothing: one transaction per batch;
 *   - rights gate: refuses to write for a source whose storage permission has
 *     not been recorded, before any row is written;
 *   - replay safe: a batch whose canonical content was already stored is a
 *     no-op (batch_key is unique);
 *   - change detection: an unchanged value adds a confirmation row, a changed
 *     one adds the next revision; observations are never updated or deleted
 *     (the database enforces this with triggers);
 *   - identity: the same issue from two providers maps to one canonical IPO.
 */
import { createHash } from "node:crypto";
import type pg from "pg";
import { istDate } from "./time.ts";
import type { CollectedBatch, CollectedIpo, CollectedObservation } from "./types.ts";

export class StorageNotPermitted extends Error {
  constructor() {
    super("storage permission for this source has not been established");
    this.name = "StorageNotPermitted";
  }
}

export interface PersistResult {
  batchId: number | null;
  duplicate: boolean;
  ipos: number;
  observationsWritten: number;
  observationsUnchanged: number;
  recordsQuarantined: number;
}

const ALPHABET = "abcdefghijklmnopqrstuvwxyz234567";

/** Name used to recognise the same issue across providers. */
export function nameKey(name: string): string {
  return name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\b(ipo|limited|ltd|pvt|private|public)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/** Deterministic canonical id: the same board and normalized name always give the same id. */
export function canonicalIpoId(board: string, key: string): string {
  const digest = createHash("sha256").update(`ipo\0${board}\0${key}`).digest();
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of digest) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5 && out.length < 20) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
    if (out.length >= 20) break;
  }
  return `ipo_${out}`;
}

function canonicalNumber(text: string): string {
  return text.includes(".") ? text.replace(/0+$/, "").replace(/\.$/, "") : text;
}

function valueHash(o: CollectedObservation): Buffer {
  const parts =
    o.state === "unavailable"
      ? ["unavailable"]
      : [
          "available",
          o.int === undefined ? "" : String(o.int),
          o.num === undefined ? "" : canonicalNumber(o.num),
          o.date ?? "",
          o.text ?? "",
        ];
  return createHash("sha256").update(parts.join("\u001f")).digest();
}

const obsKey = (f: string, d: string, s: string) => `${f}\u001f${d}\u001f${s}`;

/**
 * SHA-256 of the batch's canonical content and IST collection day (independent of order and
 * time of day). Replaying a batch the same day is a no-op; identical content on a later day is a
 * new batch whose values are recorded as confirmations.
 */
export function batchKeyOf(batch: CollectedBatch): string {
  const records = [...batch.records]
    .sort((a, b) => a.providerRef.localeCompare(b.providerRef))
    .map((r) => ({
      ref: r.providerRef,
      name: r.name,
      board: r.board,
      obs: [...r.observations]
        .sort((a, b) => obsKey(a.fieldId, a.dimensionKey ?? "", a.seriesKey ?? "").localeCompare(obsKey(b.fieldId, b.dimensionKey ?? "", b.seriesKey ?? "")))
        .map((o) => [o.fieldId, o.dimensionKey ?? "", o.seriesKey ?? "", o.state, o.int ?? null, o.num ?? null, o.date ?? null, o.text ?? null]),
    }));
  const quarantined = batch.quarantined.map((q) => [q.providerRef, q.issues]);
  return createHash("sha256").update(JSON.stringify({ s: batch.sourceId, day: istDate(batch.collectedAt), records, quarantined })).digest("hex");
}

async function resolveIpo(client: pg.PoolClient, sourceId: string, rec: CollectedIpo, batchId: number): Promise<string> {
  const mapped = await client.query<{ ipo_id: string }>(
    "SELECT ipo_id FROM ipostat.ipo_provider_ref WHERE source_id = $1 AND provider_ref = $2",
    [sourceId, rec.providerRef],
  );
  if (mapped.rows[0]) return mapped.rows[0].ipo_id;
  const key = nameKey(rec.name);
  const ipoId = canonicalIpoId(rec.board, key);
  await client.query(
    "INSERT INTO ipostat.ipo (ipo_id, board, display_name, name_key) VALUES ($1, $2, $3, $4) ON CONFLICT (ipo_id) DO NOTHING",
    [ipoId, rec.board, rec.name, key],
  );
  await client.query(
    "INSERT INTO ipostat.ipo_provider_ref (source_id, provider_ref, ipo_id, first_batch_id) VALUES ($1, $2, $3, $4) ON CONFLICT (source_id, provider_ref) DO NOTHING",
    [sourceId, rec.providerRef, ipoId, batchId],
  );
  return ipoId;
}

interface Latest {
  observationId: number;
  revisionNo: number;
  hash: Buffer;
}

export async function persistBatch(pool: pg.Pool, syncRunId: number, batch: CollectedBatch): Promise<PersistResult> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN", []);
    const source = await client.query<{ storage_status: string }>(
      "SELECT storage_status FROM ipostat.source WHERE source_id = $1",
      [batch.sourceId],
    );
    if (source.rows[0]?.storage_status !== "permitted") throw new StorageNotPermitted();

    const key = batchKeyOf(batch);
    const existing = await client.query<{ batch_id: string }>(
      "SELECT batch_id FROM ipostat.ingest_batch WHERE batch_key = $1",
      [key],
    );
    if (existing.rows[0]) {
      await client.query("COMMIT", []);
      return { batchId: Number(existing.rows[0].batch_id), duplicate: true, ipos: 0, observationsWritten: 0, observationsUnchanged: 0, recordsQuarantined: 0 };
    }

    const inserted = await client.query<{ batch_id: string }>(
      "INSERT INTO ipostat.ingest_batch (sync_run_id, source_id, batch_key, collected_at, records_seen) VALUES ($1, $2, $3, $4, $5) RETURNING batch_id",
      [syncRunId, batch.sourceId, key, batch.collectedAt, batch.records.length + batch.quarantined.length],
    );
    const batchId = Number(inserted.rows[0]!.batch_id);

    let written = 0;
    let unchanged = 0;
    for (const rec of batch.records) {
      const ipoId = await resolveIpo(client, batch.sourceId, rec, batchId);
      const history = await client.query<{
        observation_id: string;
        field_id: string;
        dimension_key: string;
        series_key: string;
        revision_no: number;
        value_hash: Buffer;
      }>(
        "SELECT observation_id, field_id, dimension_key, series_key, revision_no, value_hash FROM ipostat.observation WHERE ipo_id = $1 AND source_id = $2 ORDER BY revision_no ASC",
        [ipoId, batch.sourceId],
      );
      const latest = new Map<string, Latest>();
      for (const row of history.rows) {
        latest.set(obsKey(row.field_id, row.dimension_key, row.series_key), {
          observationId: Number(row.observation_id),
          revisionNo: row.revision_no,
          hash: row.value_hash,
        });
      }
      for (const o of rec.observations) {
        const dim = o.dimensionKey ?? "";
        const series = o.seriesKey ?? "";
        const hash = valueHash(o);
        const prior = latest.get(obsKey(o.fieldId, dim, series));
        if (prior && prior.hash.equals(hash)) {
          await client.query(
            "INSERT INTO ipostat.observation_confirmation (observation_id, batch_id, confirmed_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
            [prior.observationId, batchId, batch.collectedAt],
          );
          unchanged += 1;
          continue;
        }
        const row = await client.query<{ observation_id: string }>(
          "INSERT INTO ipostat.observation (ipo_id, field_id, dimension_key, series_key, source_id, revision_no, state, value_int, value_num, value_date, value_text, observed_at, batch_id, value_hash) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING observation_id",
          [
            ipoId, o.fieldId, dim, series, batch.sourceId, (prior?.revisionNo ?? 0) + 1, o.state,
            o.int ?? null, o.num ?? null, o.date ?? null, o.text ?? null, o.observedAt ?? null, batchId, hash,
          ],
        );
        latest.set(obsKey(o.fieldId, dim, series), { observationId: Number(row.rows[0]!.observation_id), revisionNo: (prior?.revisionNo ?? 0) + 1, hash });
        written += 1;
      }
    }

    for (const q of batch.quarantined) {
      await client.query(
        "INSERT INTO ipostat.quarantine_record (sync_run_id, provider_ref, issue_codes) VALUES ($1, $2, $3)",
        [syncRunId, q.providerRef?.slice(0, 200) ?? null, q.issues.join(",").slice(0, 500) || "unknown"],
      );
    }
    await client.query(
      "UPDATE ipostat.ingest_batch SET observations_written = $2, observations_unchanged = $3, records_quarantined = $4 WHERE batch_id = $1",
      [batchId, written, unchanged, batch.quarantined.length],
    );
    await client.query("COMMIT", []);
    return { batchId, duplicate: false, ipos: batch.records.length, observationsWritten: written, observationsUnchanged: unchanged, recordsQuarantined: batch.quarantined.length };
  } catch (err) {
    await client.query("ROLLBACK", []).catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
