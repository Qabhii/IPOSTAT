/**
 * IPO Catalogue over PostgreSQL.
 *
 * Reads ONLY the `ipostat_read` views, which already apply the display-rights
 * gate and choose the highest-priority permitted source per fact. A user
 * request never reaches an external source, so an outage there changes only
 * the freshness shown, not the stored records.
 */
import type pg from "pg";
import { istDate } from "../ingest/time.ts";
import type { Board, CatalogueSummary, Citation, DateBasis, DocumentType, FilingRecord, IpoDetailRecord, IpoRecord, IpoStatus, OfficialDocument, SectionStatus, SourceMeta, SubscriptionSnapshot } from "./domain.ts";
import { compareRecords, deriveStatus, paginate, ResearchNotFound, ResearchUnavailable, STAGE_TYPES, type CatalogueQuery, type FilingsQuery, type Paged, type ResearchReader } from "./query.ts";

const FILINGS_SOURCE = "src_sebi_filings";

interface ObsRow {
  ipo_id: string;
  field_id: string;
  dimension_key: string;
  series_key: string;
  state: "available" | "unavailable";
  value_int: string | null;
  value_num: string | null;
  value_date: string | null;
  value_text: string | null;
  observed_at: Date | null;
  collected_at: Date;
  source_url: string | null;
  source_locator: string | null;
}

interface IpoRow {
  ipo_id: string;
  board: Board;
  display_name: string;
  source_id: string;
  provider_ref: string;
}

interface SourceRow {
  source_id: string;
  display_name: string;
  attribution_url: string;
  last_success_at: Date | null;
  records_quarantined: number | null;
}

interface DocumentRow {
  company_name: string;
  ipo_id: string | null;
  doc_type: DocumentType;
  title: string;
  source_url: string;
  filed_on: string | null;
  version_no: number;
  acquisition_status: "linked" | "stored";
  source_name: string;
  first_seen_at: Date;
  last_seen_at: Date;
}

export interface PgResearchOptions {
  /** A source not checked for longer than this is flagged stale. */
  staleAfterHours: number;
  now?: () => Date;
}

const iso = (d: Date) => d.toISOString();
const shortSource = (id: string) => id.replace(/^src_/, "").slice(0, 40);

/** Trailing zeros of an exact decimal removed, to show a value as published. */
function tidy(num: string | null): string | null {
  if (num === null) return null;
  return num.includes(".") ? num.replace(/0+$/, "").replace(/\.$/, "") : num;
}

class Facts {
  readonly #rows = new Map<string, ObsRow[]>();
  add(row: ObsRow): void {
    const list = this.#rows.get(row.field_id);
    if (list) list.push(row);
    else this.#rows.set(row.field_id, [row]);
  }
  all(field: string): ObsRow[] {
    return this.#rows.get(field) ?? [];
  }
  every(): ObsRow[] {
    return [...this.#rows.values()].flat();
  }
  one(field: string): ObsRow | undefined {
    const r = this.#rows.get(field)?.[0];
    return r?.state === "available" ? r : undefined;
  }
  int(field: string): number | null {
    const v = this.one(field)?.value_int;
    return v == null ? null : Number(v);
  }
  num(field: string): string | null {
    return tidy(this.one(field)?.value_num ?? null);
  }
  date(field: string): string | null {
    return this.one(field)?.value_date ?? null;
  }
  text(field: string): string | null {
    return this.one(field)?.value_text ?? null;
  }
  /** The confirmed date when there is one, else the scheduled date. */
  milestone(event: string, schedule: string): { date: string | null; basis: DateBasis } {
    const confirmed = this.date(event);
    if (confirmed !== null) return { date: confirmed, basis: "confirmed" };
    const planned = this.date(schedule);
    return { date: planned, basis: planned === null ? null : "scheduled" };
  }
}

function toDocument(r: DocumentRow): OfficialDocument {
  return {
    type: r.doc_type,
    title: r.title,
    url: r.source_url,
    filedOn: r.filed_on,
    version: r.version_no,
    acquisition: r.acquisition_status,
    sourceName: r.source_name,
    firstSeenAt: iso(r.first_seen_at),
    lastSeenAt: iso(r.last_seen_at),
  };
}

export class PgResearchService implements ResearchReader {
  readonly #pool: pg.Pool;
  readonly #staleMs: number;
  readonly #now: () => Date;

  constructor(pool: pg.Pool, options: PgResearchOptions) {
    this.#pool = pool;
    this.#staleMs = options.staleAfterHours * 3_600_000;
    this.#now = options.now ?? (() => new Date());
  }

  async listIpos(query: CatalogueQuery): Promise<{ page: Paged<IpoRecord>; source: SourceMeta }> {
    const { records, meta } = await this.#load();
    const needle = query.search?.toLowerCase() ?? "";
    const filtered = records.filter(
      (r) =>
        (query.board === undefined || r.board === query.board) &&
        (query.status === undefined || r.status === query.status) &&
        (needle === "" || r.name.toLowerCase().includes(needle)),
    );
    filtered.sort((a, b) => compareRecords(a, b, query.sort, query.dir));
    return { page: paginate(filtered, query.page, query.pageSize), source: meta };
  }

  async summary(): Promise<{ summary: CatalogueSummary; source: SourceMeta }> {
    const { records, meta } = await this.#load();
    const byStatus: Record<IpoStatus, number> = { upcoming: 0, open: 0, closed: 0, listed: 0 };
    const byBoard: Record<Board, number> = { mainboard: 0, sme: 0 };
    for (const r of records) {
      byStatus[r.status] += 1;
      byBoard[r.board] += 1;
    }
    return { summary: { total: records.length, byStatus, byBoard, coverage: "issues entered from offer documents filed with SEBI; not every issue in the market" }, source: meta };
  }

  async getIpo(id: string): Promise<{ record: IpoDetailRecord; source: SourceMeta }> {
    const { records, meta, facts } = await this.#load(id);
    const summary = records[0];
    if (!summary) throw new ResearchNotFound();
    const f = facts.get(id) ?? new Facts();
    const docs = await this.#pool.query<DocumentRow>(
      "SELECT company_name, ipo_id, doc_type, title, source_url, filed_on::text AS filed_on, version_no, acquisition_status, source_name, first_seen_at, last_seen_at FROM ipostat_read.official_document WHERE ipo_id = $1 ORDER BY filed_on DESC NULLS LAST, document_id DESC LIMIT 100",
      [id],
    );
    const citations: Citation[] = f
      .every()
      .filter((r) => r.state === "available" && r.source_url !== null)
      .map((r) => ({ field: [r.field_id, r.dimension_key, r.series_key].filter((v) => v !== "").join(":"), url: r.source_url!, locator: r.source_locator }))
      .sort((a, b) => a.field.localeCompare(b.field));
    return {
      record: {
        ...summary,
        refundDate: f.date("schedule.refund_date"),
        creditToDematDate: f.date("schedule.demat_credit_date"),
        faceValuePaise: f.int("issue.face_value"),
        saleType: f.text("issue.sale_type"),
        exchanges: f.text("ref.exchanges"),
        nseSymbol: f.text("ref.nse_symbol"),
        bseScripCode: f.text("ref.bse_scrip_code"),
        isin: f.text("ref.isin"),
        subscription: this.#subscription(f),
        documents: docs.rows.map(toDocument),
        citations,
      },
      source: meta,
    };
  }

  async listFilings(query: FilingsQuery): Promise<{ page: Paged<FilingRecord>; source: SourceMeta }> {
    const source = await this.#source(FILINGS_SOURCE);
    const types = query.stage ? [...STAGE_TYPES[query.stage]] : null;
    // LIKE wildcards in the search text are matched literally.
    const pattern = query.search ? `%${query.search.replace(/[\\%_]/g, "\\$&")}%` : null;
    const where = [types, pattern];
    const [total, rows] = await Promise.all([
      this.#pool.query<{ n: number }>(
        "SELECT count(*)::int AS n FROM ipostat_read.official_document WHERE ($1::text[] IS NULL OR doc_type = ANY ($1)) AND ($2::text IS NULL OR company_name ILIKE $2)",
        where,
      ),
      this.#pool.query<DocumentRow>(
        "SELECT company_name, ipo_id, doc_type, title, source_url, filed_on::text AS filed_on, version_no, acquisition_status, source_name, first_seen_at, last_seen_at FROM ipostat_read.official_document WHERE ($1::text[] IS NULL OR doc_type = ANY ($1)) AND ($2::text IS NULL OR company_name ILIKE $2) ORDER BY filed_on DESC NULLS LAST, document_id DESC LIMIT $3 OFFSET $4",
        [...where, query.pageSize, (query.page - 1) * query.pageSize],
      ),
    ]);
    const totalItems = total.rows[0]!.n;
    return {
      page: {
        items: rows.rows.map((r) => ({ ...toDocument(r), company: r.company_name, ipoId: r.ipo_id })),
        page: query.page,
        pageSize: query.pageSize,
        totalItems,
        totalPages: Math.ceil(totalItems / query.pageSize),
      },
      source,
    };
  }

  #subscription(f: Facts): SectionStatus<SubscriptionSnapshot> {
    const categories = f.all("subscription.times").map((r) => ({ key: r.dimension_key, label: r.dimension_key, times: r.state === "available" ? tidy(r.value_num) : null }));
    categories.sort((a, b) => a.key.localeCompare(b.key));
    const total = f.num("subscription.total_times");
    if (total !== null) categories.push({ key: "TOTAL", label: "Total", times: total });
    if (categories.length === 0) return { status: "unavailable" };
    const observed = [...f.all("subscription.times"), ...f.all("subscription.total_times")].flatMap((r) => (r.observed_at ? [r.observed_at.getTime()] : []));
    return { status: "available", value: { observedAt: observed.length > 0 ? iso(new Date(Math.max(...observed))) : null, categories } };
  }

  /** Freshness of one displayable source; unavailable until it has succeeded once. */
  async #source(sourceId: string): Promise<SourceMeta> {
    const r = await this.#pool.query<SourceRow>(
      "SELECT s.source_id, s.display_name, s.attribution_url, f.last_success_at, l.records_quarantined FROM ipostat_read.source s LEFT JOIN ipostat_read.source_freshness f ON f.source_id = s.source_id LEFT JOIN ipostat_read.last_sync l ON l.source_id = s.source_id WHERE s.source_id = $1",
      [sourceId],
    );
    const row = r.rows[0];
    if (!row || row.last_success_at === null) throw new ResearchUnavailable("not-configured");
    return {
      provider: shortSource(row.source_id),
      providerName: row.display_name,
      attributionUrl: row.attribution_url,
      fetchedAt: iso(row.last_success_at),
      stale: this.#now().getTime() - row.last_success_at.getTime() > this.#staleMs,
      quarantined: row.records_quarantined ?? 0,
    };
  }

  /** Every displayable IPO, or just one, built from the read views. */
  async #load(id: string | null = null): Promise<{ records: IpoRecord[]; meta: SourceMeta; facts: Map<string, Facts> }> {
    const [ipos, obs] = await Promise.all([
      this.#pool.query<IpoRow>("SELECT ipo_id, board, display_name, source_id, provider_ref FROM ipostat_read.ipo WHERE ($1::text IS NULL OR ipo_id = $1)", [id]),
      this.#pool.query<ObsRow>(
        "SELECT ipo_id, field_id, dimension_key, series_key, state, value_int::text AS value_int, value_num::text AS value_num, value_date::text AS value_date, value_text, observed_at, collected_at, source_url, source_locator FROM ipostat_read.observation_current WHERE ($1::text IS NULL OR ipo_id = $1) ORDER BY ipo_id, field_id, series_key DESC, dimension_key",
        [id],
      ),
    ]);
    const first = ipos.rows[0];
    if (!first) {
      // An unknown id in a populated catalogue is "not found"; an empty catalogue is "no data yet".
      if (id !== null && (await this.#pool.query("SELECT 1 FROM ipostat_read.ipo LIMIT 1", [])).rows.length > 0) throw new ResearchNotFound();
      throw new ResearchUnavailable("not-configured");
    }
    const facts = new Map<string, Facts>();
    for (const row of obs.rows) {
      const f = facts.get(row.ipo_id) ?? new Facts();
      f.add(row);
      facts.set(row.ipo_id, f);
    }
    const today = istDate(this.#now());
    return {
      records: ipos.rows.map((ipo) => this.#record(ipo, facts.get(ipo.ipo_id) ?? new Facts(), today)),
      meta: await this.#source(first.source_id),
      facts,
    };
  }

  #record(ipo: IpoRow, f: Facts, today: string): IpoRecord {
    const open = f.milestone("event.opened_date", "schedule.open_date");
    const close = f.milestone("event.closed_date", "schedule.close_date");
    const allotment = f.milestone("event.allotted_date", "schedule.allotment_date");
    const listing = f.milestone("event.listed_date", "schedule.listing_date");
    const listingPrice = f.int("listing.price");
    const listingGain = f.num("listing.gain_percent");
    const lastClose = f.one("market.close_price");
    const listingConfirmed = listing.basis === "confirmed" || listingPrice !== null || lastClose !== undefined;
    const low = f.int("price_band.low");
    const high = f.int("price_band.high");
    const cited = f.one("event.closed_date") ?? f.one("schedule.open_date") ?? f.every().find((r) => r.source_url !== null);
    return {
      id: ipo.ipo_id,
      name: ipo.display_name,
      board: ipo.board,
      status: deriveStatus({ open: open.date, close: close.date, listingConfirmed }, today),
      datesAnnounced: open.date !== null && close.date !== null,
      listingConfirmed,
      openDate: open.date,
      closeDate: close.date,
      allotmentDate: allotment.date,
      listingDate: listing.date,
      dateBasis: { open: open.basis, close: close.basis, allotment: allotment.basis, listing: listing.basis },
      priceBand: low !== null && high !== null ? { minPaise: low, maxPaise: high } : null,
      issuePricePaise: f.int("issue.price"),
      lotSize: f.int("lot.shares"),
      minInvestmentPaise: f.int("issue.min_investment"),
      issueSizeCrore: f.num("issue.size_crore"),
      subscriptionTotalTimes: f.num("subscription.total_times"),
      listing: listingPrice !== null || listingGain !== null ? { listingPricePaise: listingPrice, listingGainPercent: listingGain } : null,
      lastClose: lastClose?.value_int ? { pricePaise: Number(lastClose.value_int), tradingDate: lastClose.series_key } : null,
      provenance: { provider: shortSource(ipo.source_id), providerRef: ipo.provider_ref, sourceUrl: cited?.source_url ?? null },
    };
  }
}
