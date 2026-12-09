/**
 * PostgreSQL-backed research reader (A08).
 *
 * Reads ONLY the `ipostat_read` views, which already apply the display-rights
 * gate and choose the highest-priority permitted source per fact. A user
 * request therefore never reaches a provider: every answer comes from what the
 * ingestion worker has stored, and carries the observation time of that data.
 *
 * Absence: a GMP the source reported as unavailable, or never reported, is
 * `gmp: null`. It is never zero; zero appears only when a source reported it.
 */
import type pg from "pg";
import type {
  Board,
  CatalogueSummary,
  GmpHistoryPoint,
  GmpReading,
  IpoDetailRecord,
  IpoRecord,
  IpoStatus,
  SectionStatus,
  SourceMeta,
  SubscriptionSnapshot,
} from "./domain.ts";
import {
  compareRecords,
  paginate,
  ResearchNotFound,
  ResearchUnavailable,
  type CatalogueQuery,
  type Paged,
  type ResearchReader,
} from "./service.ts";
import { istDate } from "../ingest/time.ts";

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
  priority: number;
}

export interface PgResearchOptions {
  /** Data older than this is flagged stale (the worker normally runs once a day). */
  staleAfterHours: number;
  now?: () => Date;
}

const iso = (d: Date) => d.toISOString();
const shortSource = (id: string) => id.replace(/^src_/, "").slice(0, 40);

function dateText(v: string | Date | null): string | null {
  if (v === null) return null;
  return v instanceof Date ? v.toISOString().slice(0, 10) : v.slice(0, 10);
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
  one(field: string): ObsRow | undefined {
    return this.#rows.get(field)?.[0];
  }
  int(field: string): number | null {
    const r = this.one(field);
    return r && r.state === "available" && r.value_int !== null ? Number(r.value_int) : null;
  }
  num(field: string): string | null {
    const r = this.one(field);
    return r && r.state === "available" ? r.value_num : null;
  }
  date(field: string): string | null {
    const r = this.one(field);
    return r && r.state === "available" ? dateText(r.value_date) : null;
  }
  text(field: string): string | null {
    const r = this.one(field);
    return r && r.state === "available" ? r.value_text : null;
  }
}

/** Trailing zeros of an exact decimal removed, to show a value as published. */
function tidy(num: string | null): string | null {
  if (num === null) return null;
  return num.includes(".") ? num.replace(/0+$/, "").replace(/\.$/, "") : num;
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
    const needle = query.search?.toLowerCase();
    const filtered = records.filter(
      (r) =>
        (query.board === undefined || r.board === query.board) &&
        (query.status === undefined || r.status === query.status) &&
        (needle === undefined || needle === "" || r.name.toLowerCase().includes(needle)) &&
        (query.hasGmp !== true || r.gmp !== null),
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
    return {
      summary: {
        total: records.length,
        byStatus,
        byBoard,
        withGmp: records.filter((r) => r.gmp !== null).length,
        coverage: "issues stored from the latest daily collection",
      },
      source: meta,
    };
  }

  async getIpo(id: string): Promise<{ record: IpoDetailRecord; source: SourceMeta }> {
    const { records, meta, facts } = await this.#load();
    const summary = records.find((r) => r.id === id);
    if (!summary) throw new ResearchNotFound();
    const f = facts.get(id) ?? new Facts();

    const history = await this.#pool.query<{
      series_key: string;
      field_id: string;
      state: "available" | "unavailable";
      value_int: string | null;
      value_num: string | null;
    }>(
      "SELECT DISTINCT ON (field_id, series_key) series_key, field_id, state, value_int::text AS value_int, value_num::text AS value_num FROM ipostat_read.observation_history WHERE ipo_id = $1 AND field_id IN ('gmp.value', 'gmp.percent') ORDER BY field_id, series_key, revision_no DESC",
      [id],
    );
    const byDay = new Map<string, GmpHistoryPoint>();
    for (const row of history.rows) {
      const point = byDay.get(row.series_key) ?? { date: row.series_key, premiumPaise: null, percentage: null };
      if (row.state === "available") {
        if (row.field_id === "gmp.value" && row.value_int !== null) point.premiumPaise = Number(row.value_int);
        if (row.field_id === "gmp.percent") point.percentage = tidy(row.value_num);
      }
      byDay.set(row.series_key, point);
    }
    const gmpHistory: SectionStatus<GmpHistoryPoint[]> =
      byDay.size === 0 ? { status: "unavailable" } : { status: "available", value: [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date)) };

    const observedAt = f.all("subscription.times").concat(f.all("subscription.total_times")).map((r) => r.observed_at ?? r.collected_at);
    const categories = f.all("subscription.times").map((r) => ({ key: r.dimension_key, label: r.dimension_key, times: r.state === "available" ? tidy(r.value_num) : null }));
    const total = f.num("subscription.total_times");
    if (total !== null) categories.push({ key: "TOTAL", label: "Total", times: tidy(total) });
    const subscription: SectionStatus<SubscriptionSnapshot> =
      categories.length === 0
        ? { status: "unavailable" }
        : {
            status: "available",
            value: {
              observedAt: observedAt.length ? iso(new Date(Math.max(...observedAt.map((d) => d.getTime())))) : null,
              categories: categories.sort((a, b) => (a.key === "TOTAL" ? 1 : b.key === "TOTAL" ? -1 : a.key.localeCompare(b.key))),
            },
          };

    return {
      record: {
        ...summary,
        refundDate: null,
        creditToDematDate: null,
        faceValuePaise: null,
        saleType: null,
        exchanges: f.text("ref.exchanges"),
        nseSymbol: f.text("ref.nse_symbol"),
        bseScripCode: f.text("ref.bse_scrip_code"),
        subscription,
        gmpHistory,
      },
      source: meta,
    };
  }

  /** One consistent snapshot of every displayable IPO, built from the read views. */
  async #load(): Promise<{ records: IpoRecord[]; meta: SourceMeta; facts: Map<string, Facts> }> {
    const [ipos, obs, sources, syncs] = await Promise.all([
      this.#pool.query<IpoRow>("SELECT ipo_id, board, display_name, source_id, provider_ref FROM ipostat_read.ipo", []),
      this.#pool.query<ObsRow>(
        "SELECT ipo_id, field_id, dimension_key, series_key, state, value_int::text AS value_int, value_num::text AS value_num, value_date::text AS value_date, value_text, observed_at, collected_at FROM ipostat_read.observation_current ORDER BY ipo_id, field_id, series_key DESC, dimension_key",
        [],
      ),
      this.#pool.query<SourceRow>("SELECT source_id, display_name, attribution_url, priority FROM ipostat_read.source ORDER BY priority, source_id", []),
      this.#pool.query<{ source_id: string; collected_at: Date; records_quarantined: number }>(
        "SELECT source_id, collected_at, records_quarantined FROM ipostat_read.last_sync",
        [],
      ),
    ]);
    const lastSync = syncs.rows.reduce<Date | null>((m, r) => (m === null || r.collected_at > m ? r.collected_at : m), null);
    const source = sources.rows[0];
    if (!source || lastSync === null || ipos.rows.length === 0) throw new ResearchUnavailable("not-configured");

    const facts = new Map<string, Facts>();
    for (const row of obs.rows) {
      const f = facts.get(row.ipo_id) ?? new Facts();
      f.add(row);
      facts.set(row.ipo_id, f);
    }
    const today = istDate(this.#now());
    const records = ipos.rows.map((ipo) => this.#record(ipo, facts.get(ipo.ipo_id) ?? new Facts(), today));
    const quarantined = syncs.rows.reduce((n, r) => n + r.records_quarantined, 0);
    const meta: SourceMeta = {
      provider: shortSource(source.source_id),
      providerName: source.display_name,
      attributionUrl: source.attribution_url,
      fetchedAt: iso(lastSync),
      stale: this.#now().getTime() - lastSync.getTime() > this.#staleMs,
      plan: null,
      quarantined,
    };
    return { records, meta, facts };
  }

  #record(ipo: IpoRow, f: Facts, today: string): IpoRecord {
    const open = f.date("schedule.open_date");
    const close = f.date("schedule.close_date");
    const listingPrice = f.int("listing.price");
    const listingGain = tidy(f.num("listing.gain_percent"));
    const listingConfirmed = listingPrice !== null || listingGain !== null;
    const stored = f.text("lifecycle.status");
    const status: IpoStatus =
      stored === "upcoming" || stored === "open" || stored === "closed" || stored === "listed"
        ? stored
        : listingConfirmed
          ? "listed"
          : open !== null && today < open
            ? "upcoming"
            : close !== null && today > close
              ? "closed"
              : open !== null
                ? "open"
                : "upcoming";

    // Latest reading day wins (rows are ordered series_key DESC).
    let gmp: GmpReading | null = null;
    const gmpRow = f.one("gmp.value");
    if (gmpRow && gmpRow.state === "available" && gmpRow.value_int !== null) {
      const pct = f.all("gmp.percent").find((r) => r.series_key === gmpRow.series_key);
      gmp = {
        premiumPaise: Number(gmpRow.value_int),
        percentage: pct && pct.state === "available" ? tidy(pct.value_num) : null,
        observedAt: iso(gmpRow.observed_at ?? gmpRow.collected_at),
      };
    }
    const low = f.int("price_band.low");
    const high = f.int("price_band.high");
    return {
      id: ipo.ipo_id,
      name: ipo.display_name,
      board: ipo.board,
      status,
      datesAnnounced: open !== null && close !== null,
      listingConfirmed,
      openDate: open,
      closeDate: close,
      allotmentDate: f.date("schedule.allotment_date"),
      listingDate: f.date("schedule.listing_date"),
      priceBand: low !== null && high !== null ? { minPaise: low, maxPaise: high } : null,
      issuePricePaise: f.int("issue.price"),
      lotSize: f.int("lot.shares"),
      minInvestmentPaise: f.int("issue.min_investment"),
      issueSizeCrore: tidy(f.num("issue.size_crore")),
      gmp,
      subscriptionTotalTimes: tidy(f.num("subscription.total_times")),
      listing: listingConfirmed ? { listingPricePaise: listingPrice, listingGainPercent: listingGain } : null,
      provenance: { provider: shortSource(ipo.source_id), providerRef: ipo.provider_ref, sourceUrl: f.text("ref.source_url") },
    };
  }
}

