/**
 * Identity resolution shared by every ingestion path.
 *
 * The same issuer is spelled differently across SEBI titles, offer documents
 * and exchanges ("FOO (INDIA) LTD." / "Foo India Limited"). `nameKey` removes
 * those differences; ids are deterministic hashes of it, so two sources that
 * name the same issuer reach the same company and the same IPO without
 * coordination. Spellings it cannot reconcile are recorded in company_alias.
 */
import { createHash } from "node:crypto";
import type pg from "pg";

const ALPHABET = "abcdefghijklmnopqrstuvwxyz234567";

/** Name used to recognise the same issuer across sources. */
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

function shortHash(input: string): string {
  const digest = createHash("sha256").update(input).digest();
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
  return out;
}

/** Deterministic canonical id: the same board and normalized name always give the same id. */
export function canonicalIpoId(board: string, key: string): string {
  return `ipo_${shortHash(`ipo\0${board}\0${key}`)}`;
}

export function canonicalCompanyId(key: string): string {
  return `cmp_${shortHash(`company\0${key}`)}`;
}

export interface ResolvedCompany {
  companyId: string;
  /** The issuer's canonical key, which differs from the given name's key when an alias applied. */
  key: string;
}

/** Finds the issuer by alias, then by name, else creates it. Runs inside the caller's transaction. */
export async function resolveCompany(client: pg.PoolClient, name: string): Promise<ResolvedCompany> {
  const key = nameKey(name);
  if (key === "") throw new Error("company name has no identifying characters");
  const alias = await client.query<{ company_id: string; name_key: string }>(
    "SELECT c.company_id, c.name_key FROM ipostat.company_alias a JOIN ipostat.company c ON c.company_id = a.company_id WHERE a.name_key = $1",
    [key],
  );
  if (alias.rows[0]) return { companyId: alias.rows[0].company_id, key: alias.rows[0].name_key };
  const companyId = canonicalCompanyId(key);
  await client.query(
    "INSERT INTO ipostat.company (company_id, display_name, name_key) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
    [companyId, name.trim(), key],
  );
  return { companyId, key };
}

/**
 * Records that `alias` is another spelling of `company`, and moves filings
 * already stored under the other spelling to the canonical issuer.
 */
export async function recordAlias(client: pg.PoolClient, alias: string, company: string): Promise<void> {
  const target = await resolveCompany(client, company);
  const aliasKey = nameKey(alias);
  if (aliasKey === "" || aliasKey === target.key) return;
  await client.query("INSERT INTO ipostat.company_alias (name_key, company_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [aliasKey, target.companyId]);
  await client.query("UPDATE ipostat.official_document SET company_id = $2 WHERE company_id = $1", [canonicalCompanyId(aliasKey), target.companyId]);
}
