/**
 * SEBI public-issue filing lists: parsing and a polite client.
 *
 * Scope (see the src_sebi_filings row): filing title, filing date and direct
 * link. Nothing is copied from the filings themselves and no file is fetched.
 *
 * Only the three public list pages are requested, which show the newest 25
 * filings each. SEBI's paging endpoint refused an automated request
 * (2026-12-24), so it is not used; older filings come from a list page the
 * owner saves in a browser. A refusal is never worked around: the client
 * raises AccessRefused and the collector stays paused until someone resumes it.
 */
export const SEBI_SOURCE_ID = "src_sebi_filings";
export const SEBI_ORIGIN = "https://www.sebi.gov.in";

export const STREAMS = ["draft", "rhp", "prospectus"] as const;
export type Stream = (typeof STREAMS)[number];

const SMID: Record<Stream, number> = { draft: 10, rhp: 11, prospectus: 12 };
export function listUrl(stream: Stream): string {
  return `${SEBI_ORIGIN}/sebiweb/home/HomeAction.do?doListing=yes&sid=3&ssid=15&smid=${SMID[stream]}`;
}

export type DocType =
  | "drhp"
  | "udrhp"
  | "drhp_addendum"
  | "draft_abridged_prospectus"
  | "rhp"
  | "rhp_addendum"
  | "abridged_prospectus"
  | "prospectus"
  | "prospectus_addendum"
  | "other";

export interface Filing {
  company: string;
  docType: DocType;
  title: string;
  url: string;
  /** YYYY-MM-DD */
  filedOn: string;
}

export interface ParsedList {
  filings: Filing[];
  /** Rows that could not be read, as issue codes. */
  rejected: string[];
}

export class ListLayoutChanged extends Error {
  constructor() {
    super("the filing list no longer has the expected layout");
    this.name = "ListLayoutChanged";
  }
}
export class AccessRefused extends Error {
  readonly status: number;
  constructor(status: number) {
    super("the source refused the request");
    this.name = "AccessRefused";
    this.status = status;
  }
}
export class SourceUnavailable extends Error {
  constructor() {
    super("the source could not be reached");
    this.name = "SourceUnavailable";
  }
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function decode(text: string): string {
  return text
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&rsquo;|&lsquo;/g, "'")
    .replace(/&ndash;/g, "–")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function toIso(text: string): string | null {
  const m = /^([A-Za-z]{3}) (\d{1,2}), (\d{4})$/.exec(text.trim());
  const month = m ? MONTHS.indexOf(m[1]!.toLowerCase()) : -1;
  if (!m || month < 0) return null;
  const iso = `${m[3]}-${String(month + 1).padStart(2, "0")}-${m[2]!.padStart(2, "0")}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null;
}

/** Splits "Foo India Limited - Addendum to DRHP" into the issuer and what was filed. */
export function splitTitle(title: string): { company: string; what: string } | null {
  // Issuer names end in Limited/Ltd ("Limite" is a real typing error in the list).
  const bySuffix = /^(.*?\b(?:limited|ltd\.?|limite))(?![a-z])[\s\-–—_:]*(.+)$/i.exec(title);
  const m = bySuffix ?? /^(.+?)\s+[-–—_]\s*(.+)$/.exec(title);
  if (!m) return null;
  const company = m[1]!.trim();
  return company.length < 3 || company.length > 200 ? null : { company, what: m[2]!.trim() };
}

export function classify(what: string, stream: Stream): DocType {
  const w = what.toLowerCase();
  if (/addend|corrigend/.test(w)) {
    if (/drhp|draft/.test(w)) return "drhp_addendum";
    if (/rhp|red herring/.test(w)) return "rhp_addendum";
    return stream === "draft" ? "drhp_addendum" : stream === "rhp" ? "rhp_addendum" : "prospectus_addendum";
  }
  if (/abridged/.test(w)) return stream === "draft" || /draft/.test(w) ? "draft_abridged_prospectus" : "abridged_prospectus";
  if (/udrhp|updated draft/.test(w)) return "udrhp";
  if (/drhp|draft/.test(w)) return "drhp";
  if (/rhp|red herring/.test(w)) return "rhp";
  if (/prospectus/.test(w)) return "prospectus";
  return "other";
}

function officialUrl(raw: string): string | null {
  try {
    const url = new URL(raw.trim().replace(/&amp;/g, "&"), SEBI_ORIGIN);
    return url.protocol === "https:" && url.hostname === "www.sebi.gov.in" && url.href.length <= 1_000 ? url.href : null;
  } catch {
    return null;
  }
}

export function parseList(html: string, stream: Stream): ParsedList {
  if (!/\d+ to \d+ of \d+ records/.test(html)) throw new ListLayoutChanged();
  const filings: Filing[] = [];
  const rejected: string[] = [];
  const rows = html.match(/<tr role='row' class='(?:odd|even)'>[\s\S]*?<\/tr>/g) ?? [];
  for (const row of rows) {
    const filedOn = toIso(decode(/<td>([\s\S]*?)<\/td>/.exec(row)?.[1] ?? ""));
    // The abridged prospectus is a second link nested in the first one's text (and repeated in its title attribute).
    const body = /class="points">([\s\S]*)$/.exec(row)?.[1];
    const mainUrl = /<a href="([^"]+)"/.exec(row)?.[1];
    if (!filedOn || body === undefined || !mainUrl) {
      rejected.push("row_layout");
      continue;
    }
    const nested = /<a href=\s*'([^']+)'[^>]*>([\s\S]*?)<\/a>/.exec(body);
    const links: Array<[string, string]> = [[mainUrl, body.split(/<br\s*\/?>|<\/a>/)[0]!]];
    if (nested) links.push([nested[1]!, nested[2]!]);
    for (const [href, text] of links) {
      const title = decode(text).slice(0, 300);
      const url = officialUrl(href);
      const parts = splitTitle(title);
      if (!url) rejected.push("link_not_official");
      else if (!parts) rejected.push("title_unrecognised");
      else filings.push({ company: parts.company, docType: classify(parts.what, stream), title, url, filedOn });
    }
  }
  if (filings.length === 0) throw new ListLayoutChanged();
  return { filings, rejected };
}

// ---- client ----

const MAX_BYTES = 5 * 1024 * 1024;
const REFUSED = new Set([401, 403, 407, 429, 451, 530]);

export interface FetchListOptions {
  signal: AbortSignal;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  timeoutMs?: number;
}

/** One list page. Retries twice, only when the source did not answer; never after a refusal. */
export async function fetchList(stream: Stream, options: FetchListOptions): Promise<string> {
  const doFetch = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  for (let attempt = 0; ; attempt += 1) {
    options.signal.throwIfAborted();
    let response: Response | null = null;
    let body = "";
    try {
      response = await doFetch(listUrl(stream), {
        // An honest, generic client name: never a browser's.
        headers: { "user-agent": "ipo-research-bot/0.1", accept: "text/html" },
        redirect: "error",
        signal: AbortSignal.any([options.signal, AbortSignal.timeout(options.timeoutMs ?? 25_000)]),
      });
      body = await response.text();
    } catch {
      options.signal.throwIfAborted();
    }
    if (response) {
      if (REFUSED.has(response.status) || /Unauthorized Request Blocked/i.test(body)) throw new AccessRefused(response.status);
      if (response.ok && body !== "") {
        if (body.length > MAX_BYTES) throw new ListLayoutChanged();
        return body;
      }
      if (response.status < 500) throw new SourceUnavailable();
    }
    if (attempt >= 2) throw new SourceUnavailable();
    await sleep(5_000 * 2 ** attempt);
  }
}
