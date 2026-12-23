/**
 * Durable, content-addressed storage for document files.
 *
 * Files live under DOCUMENT_STORE_DIR (default storage/documents, outside Git
 * and outside build output) at <first two hex>/<sha256>.pdf, so identical
 * content is stored once and never overwritten. Each document keeps every
 * version it has had. A copy is kept only when the source's
 * file_storage_status is recorded as permitted; otherwise the official link
 * is the record. This is the hand-off point for the future document
 * intelligence service, which reads files by content hash.
 */
import { createHash } from "node:crypto";
import { mkdir, open, rename, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import type pg from "pg";

const MAX_BYTES = 200 * 1024 * 1024;

export type StoreResult =
  | { status: "stored" | "unchanged"; version: number; sha256: string }
  | { status: "refused"; reason: "file_storage_not_permitted" | "unknown_document" | "not_a_pdf" };

async function writeOnce(root: string, relative: string, bytes: Buffer): Promise<void> {
  const target = join(root, relative);
  const existing = await stat(target).catch(() => null);
  if (existing?.size === bytes.length) return;
  await mkdir(dirname(target), { recursive: true, mode: 0o700 });
  const partial = `${target}.${process.pid}.partial`;
  const file = await open(partial, "w", 0o600);
  try {
    await file.writeFile(bytes);
    await file.sync();
  } finally {
    await file.close();
  }
  await rename(partial, target);
}

export async function storeDocumentFile(
  pool: pg.Pool,
  root: string,
  documentId: number,
  bytes: Buffer,
  acquiredBy: "manual_import" | "download",
): Promise<StoreResult> {
  const doc = await pool.query<{ file_storage_status: string }>(
    "SELECT s.file_storage_status FROM ipostat.official_document d JOIN ipostat.source s ON s.source_id = d.source_id WHERE d.document_id = $1",
    [documentId],
  );
  if (!doc.rows[0]) return { status: "refused", reason: "unknown_document" };
  if (doc.rows[0].file_storage_status !== "permitted") return { status: "refused", reason: "file_storage_not_permitted" };
  if (bytes.length === 0 || bytes.length > MAX_BYTES || bytes.subarray(0, 5).toString("latin1") !== "%PDF-") return { status: "refused", reason: "not_a_pdf" };

  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const relative = `${sha256.slice(0, 2)}/${sha256}.pdf`;
  // The file is durable before the row that points to it.
  await writeOnce(root, relative, bytes);
  const client = await pool.connect();
  try {
    await client.query("BEGIN", []);
    await client.query("SELECT pg_advisory_xact_lock(724120262, $1)", [documentId]);
    const known = await client.query<{ version_no: number; content_sha256: string }>(
      "SELECT version_no, content_sha256 FROM ipostat.document_file WHERE document_id = $1 ORDER BY version_no",
      [documentId],
    );
    const same = known.rows.find((r) => r.content_sha256 === sha256);
    const version = same?.version_no ?? (known.rows.at(-1)?.version_no ?? 0) + 1;
    if (!same) {
      await client.query(
        "INSERT INTO ipostat.document_file (document_id, version_no, content_sha256, byte_size, storage_path, acquired_by) VALUES ($1, $2, $3, $4, $5, $6)",
        [documentId, version, sha256, bytes.length, relative, acquiredBy],
      );
    }
    await client.query("COMMIT", []);
    return { status: same ? "unchanged" : "stored", version, sha256 };
  } catch (err) {
    await client.query("ROLLBACK", []).catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
