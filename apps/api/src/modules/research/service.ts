/**
 * Read-only IPO research service (A07/master directive).
 *
 * Data path: authorized provider -> adapter (validation, normalization) ->
 * this service's bounded in-memory cache -> research routes.
 *
 * Why a cache and not PostgreSQL yet: long-term storage needs (a) the O-3
 * least-privilege roles, still pending owner approval, and (b) the provider's
 * written storage/retention permission, still unconfirmed. IPO Guru's
 * published guidance allows a short client-side cache ("a 5-15 minute
 * cache"), so freshness is 5-15 minutes and a copy past that window is only
 * served, flagged `stale`, while the provider is failing, for at most
 * `maxStaleSeconds`. A PostgreSQL-backed store replaces the cache behind the
 * same interface once both gates are cleared.
 *
 * No synthetic or substitute data exists on this path: if the provider is
 * not configured or fails with nothing cached, callers get an explicit
 * unavailable error.
 */
import { ProviderError } from "../providers/ipoguru/client.ts";
import type {
  Board,
  CatalogueSummary,
  ProviderCapabilities,
  GmpHistoryPoint,
  IpoDetailRecord,
  IpoRecord,
  IpoStatus,
  SectionStatus,
  SourceMeta,
  SubscriptionSnapshot,
} from "./domain.ts";

export interface CatalogueResult {
  plan: string | null;
  records: IpoRecord[];
  quarantined: number;
}

export interface DetailResult {
  plan: string | null;
  record: Omit<IpoDetailRecord, "subscription" | "gmpHistory">;
}

/** What a provider adapter must supply to the research service. */
export interface ResearchSource {
  readonly provider: string;
  readonly providerName: string;
  readonly attributionUrl: string;
  readonly capabilities: ProviderCapabilities;
  /** Human-readable window the catalogue covers (e.g. "issues opened in the last 6 months"). */
  readonly coverage: string;
  /** Requests left today as last reported by the provider, if known. */
  remainingToday?(): number | null;
  catalogue(): Promise<CatalogueResult>;
  detail(providerRef: string): Promise<DetailResult>;
  gmpHistory(providerRef: string): Promise<GmpHistoryPoint[]>;
  subscription(providerRef: string): Promise<SubscriptionSnapshot>;
}

export type UnavailableReason = "not-configured" | "upstream";

export class ResearchUnavailable extends Error {
  readonly reason: UnavailableReason;
  constructor(reason: UnavailableReason) {
    super(`Research data unavailable: ${reason}`);
    this.name = "ResearchUnavailable";
    this.reason = reason;
  }
}

export class ResearchNotFound extends Error {
  constructor() {
    super("IPO not found");
    this.name = "ResearchNotFound";
  }
}

/** What the research routes need; implemented by the in-memory provider cache and by the PostgreSQL reader. */
export interface ResearchReader {
  listIpos(query: CatalogueQuery): Promise<{ page: Paged<IpoRecord>; source: SourceMeta }>;
  summary(): Promise<{ summary: CatalogueSummary; source: SourceMeta }>;
  getIpo(id: string): Promise<{ record: IpoDetailRecord; source: SourceMeta }>;
}

export type SortField = "openDate" | "closeDate" | "name" | "gmpPercent";

export interface CatalogueQuery {
  board?: Board | undefined;
  status?: IpoStatus | undefined;
  search?: string | undefined;
  /** Only records with a current GMP reading. */
  hasGmp?: boolean | undefined;
  sort: SortField;
  dir: "asc" | "desc";
  page: number;
  pageSize: number;
}

export interface Paged<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface ResearchServiceOptions {
  freshSeconds: number;
  maxStaleSeconds: number;
  maxEntries?: number;
  now?: () => number;
  onProviderError?: (error: unknown, operation: string) => void;
  onQuarantine?: (count: number) => void;
}

interface Entry<T> {
  value: T;
  fetchedAt: number;
}

interface Cached<T> {
  value: T;
  fetchedAt: number;
  stale: boolean;
}

const DEFAULT_MAX_ENTRIES = 300;

export class ResearchService implements ResearchReader {
  readonly #source: ResearchSource | null;
  readonly #freshMs: number;
  readonly #maxStaleMs: number;
  readonly #maxEntries: number;
  readonly #now: () => number;
  readonly #onProviderError: (error: unknown, operation: string) => void;
  readonly #onQuarantine: (count: number) => void;
  readonly #entries = new Map<string, Entry<unknown>>();
  readonly #inflight = new Map<string, Promise<Entry<unknown>>>();

  constructor(source: ResearchSource | null, options: ResearchServiceOptions) {
    this.#source = source;
    this.#freshMs = options.freshSeconds * 1000;
    this.#maxStaleMs = options.maxStaleSeconds * 1000;
    this.#maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES;
    this.#now = options.now ?? Date.now;
    this.#onProviderError = options.onProviderError ?? (() => undefined);
    this.#onQuarantine = options.onQuarantine ?? (() => undefined);
  }

  get configured(): boolean {
    return this.#source !== null;
  }

  async listIpos(query: CatalogueQuery): Promise<{ page: Paged<IpoRecord>; source: SourceMeta }> {
    const catalogue = await this.#catalogue();
    const needle = query.search?.toLowerCase();
    const filtered = catalogue.value.records.filter(
      (r) =>
        (query.board === undefined || r.board === query.board) &&
        (query.status === undefined || r.status === query.status) &&
        (needle === undefined || needle === "" || r.name.toLowerCase().includes(needle)) &&
        (query.hasGmp !== true || r.gmp !== null),
    );
    const sorted = filtered.sort((a, b) => compareRecords(a, b, query.sort, query.dir));
    return { page: paginate(sorted, query.page, query.pageSize), source: this.#meta(catalogue) };
  }

  /** Counts per lifecycle and board over the provider's coverage window. */
  async summary(): Promise<{ summary: CatalogueSummary; source: SourceMeta }> {
    const source = this.#require();
    const catalogue = await this.#catalogue();
    const records = catalogue.value.records;
    const byStatus: Record<IpoStatus, number> = { upcoming: 0, open: 0, closed: 0, listed: 0 };
    const byBoard: Record<Board, number> = { mainboard: 0, sme: 0 };
    for (const r of records) {
      byStatus[r.status] += 1;
      byBoard[r.board] += 1;
    }
    return {
      summary: { total: records.length, byStatus, byBoard, withGmp: records.filter((r) => r.gmp !== null).length, coverage: source.coverage },
      source: this.#meta(catalogue),
    };
  }

  /** The configured provider's declared capabilities, or null when none is configured. */
  get capabilities(): ProviderCapabilities | null {
    return this.#source?.capabilities ?? null;
  }

  /** Requests left today as last reported by the provider. */
  remainingToday(): number | null {
    return this.#source?.remainingToday?.() ?? null;
  }

  /** Current cached catalogue records (no provider call), for the sync scheduler. */
  cachedRecords(): IpoRecord[] | null {
    const entry = this.#entries.get("catalogue") as Entry<CatalogueResult> | undefined;
    return entry ? entry.value.records : null;
  }

  /** Scheduler refresh: reloads now (single-flight), bypassing freshness. Throws on failure. */
  async refreshCatalogue(): Promise<void> {
    const source = this.#require();
    await this.#refresh("catalogue", async () => {
      const result = await source.catalogue();
      if (result.quarantined > 0) this.#onQuarantine(result.quarantined);
      return result;
    });
  }

  /** Scheduler refresh of one IPO's detail sections. Plan-gated sections are skipped silently. */
  async refreshIpo(providerRef: string, sections: ReadonlyArray<"detail" | "subscription" | "gmp-history">): Promise<void> {
    const source = this.#require();
    for (const section of sections) {
      const load =
        section === "detail"
          ? () => source.detail(providerRef)
          : section === "subscription"
            ? () => source.subscription(providerRef)
            : () => source.gmpHistory(providerRef);
      try {
        await this.#refresh(`${section}:${providerRef}`, load as () => Promise<unknown>);
      } catch (err) {
        if (err instanceof ProviderError && err.kind === "plan") continue;
        throw err;
      }
    }
  }

  async getIpo(id: string): Promise<{ record: IpoDetailRecord; source: SourceMeta }> {
    const source = this.#require();
    const catalogue = await this.#catalogue();
    const summary = catalogue.value.records.find((r) => r.id === id);
    if (!summary) throw new ResearchNotFound();
    const ref = summary.provenance.providerRef;

    let detail: Cached<DetailResult>;
    try {
      detail = await this.#cached(`detail:${ref}`, () => source.detail(ref), "detail");
    } catch (err) {
      if (err instanceof ProviderError && err.kind === "not-found") throw new ResearchNotFound();
      throw err;
    }
    const [subscription, gmpHistory] = await Promise.all([
      this.#section(`subscription:${ref}`, () => source.subscription(ref), "subscription"),
      this.#section(`gmp-history:${ref}`, () => source.gmpHistory(ref), "gmp-history"),
    ]);
    return {
      record: { ...detail.value.record, id: summary.id, subscription, gmpHistory },
      source: {
        ...this.#meta(catalogue),
        fetchedAt: new Date(detail.fetchedAt).toISOString(),
        stale: detail.stale || catalogue.stale,
        plan: detail.value.plan ?? catalogue.value.plan,
      },
    };
  }

  #require(): ResearchSource {
    if (!this.#source) throw new ResearchUnavailable("not-configured");
    return this.#source;
  }

  #catalogue(): Promise<Cached<CatalogueResult>> {
    const source = this.#require();
    return this.#cached(
      "catalogue",
      async () => {
        const result = await source.catalogue();
        if (result.quarantined > 0) this.#onQuarantine(result.quarantined);
        return result;
      },
      "catalogue",
    );
  }

  async #section<T>(key: string, load: () => Promise<T>, op: string): Promise<SectionStatus<T>> {
    try {
      const cached = await this.#cached(key, load, op);
      return { status: "available", value: cached.value };
    } catch (err) {
      if (err instanceof ProviderError && err.kind === "plan") return { status: "not-in-plan" };
      return { status: "unavailable" };
    }
  }

  /** Fresh value, else a single-flight refresh, else (on failure) a bounded stale copy. */
  async #cached<T>(key: string, load: () => Promise<T>, op: string): Promise<Cached<T>> {
    const now = this.#now();
    const existing = this.#entries.get(key) as Entry<T> | undefined;
    if (existing && now - existing.fetchedAt < this.#freshMs) {
      return { value: existing.value, fetchedAt: existing.fetchedAt, stale: false };
    }
    try {
      const entry = await this.#refresh(key, load);
      return { value: entry.value, fetchedAt: entry.fetchedAt, stale: false };
    } catch (err) {
      this.#onProviderError(err, op);
      if (existing && this.#now() - existing.fetchedAt < this.#maxStaleMs) {
        return { value: existing.value, fetchedAt: existing.fetchedAt, stale: true };
      }
      if (err instanceof ProviderError && (err.kind === "plan" || err.kind === "not-found")) throw err;
      throw new ResearchUnavailable("upstream");
    }
  }

  #refresh<T>(key: string, load: () => Promise<T>): Promise<Entry<T>> {
    const pending = this.#inflight.get(key) as Promise<Entry<T>> | undefined;
    if (pending) return pending;
    const promise = load()
      .then((value) => {
        const entry: Entry<T> = { value, fetchedAt: this.#now() };
        this.#entries.delete(key);
        this.#entries.set(key, entry);
        while (this.#entries.size > this.#maxEntries) {
          const oldest = this.#entries.keys().next().value;
          if (oldest === undefined) break;
          this.#entries.delete(oldest);
        }
        return entry;
      })
      .finally(() => this.#inflight.delete(key));
    this.#inflight.set(key, promise as Promise<Entry<unknown>>);
    return promise;
  }

  #meta(catalogue: Cached<CatalogueResult>): SourceMeta {
    const source = this.#require();
    return {
      provider: source.provider,
      providerName: source.providerName,
      attributionUrl: source.attributionUrl,
      fetchedAt: new Date(catalogue.fetchedAt).toISOString(),
      stale: catalogue.stale,
      plan: catalogue.value.plan,
      quarantined: catalogue.value.quarantined,
    };
  }
}

export function compareRecords(a: IpoRecord, b: IpoRecord, sort: SortField, dir: "asc" | "desc"): number {
  const sign = dir === "asc" ? 1 : -1;
  if (sort === "gmpPercent") {
    // Highest comparable (percentage) reading first; records without one last.
    const ap = a.gmp?.percentage == null ? null : Number(a.gmp.percentage);
    const bp = b.gmp?.percentage == null ? null : Number(b.gmp.percentage);
    if (ap === null && bp === null) return a.name.localeCompare(b.name, "en") || a.id.localeCompare(b.id);
    if (ap === null) return 1;
    if (bp === null) return -1;
    return sign * (ap - bp) || a.name.localeCompare(b.name, "en") || a.id.localeCompare(b.id);
  }
  if (sort === "name") {
    return sign * a.name.localeCompare(b.name, "en", { sensitivity: "base" }) || a.id.localeCompare(b.id);
  }
  const av = a[sort];
  const bv = b[sort];
  // Unannounced dates always sort last, in either direction.
  if (av === null && bv === null) return a.name.localeCompare(b.name, "en") || a.id.localeCompare(b.id);
  if (av === null) return 1;
  if (bv === null) return -1;
  return sign * (av < bv ? -1 : av > bv ? 1 : 0) || a.name.localeCompare(b.name, "en") || a.id.localeCompare(b.id);
}

export function paginate<T>(items: T[], page: number, pageSize: number): Paged<T> {
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const current = Math.min(Math.max(1, page), totalPages);
  const start = (current - 1) * pageSize;
  return { items: items.slice(start, start + pageSize), page: current, pageSize, totalItems, totalPages };
}
