/**
 * Pure, dependency-free filter/sort/pagination logic for the IPO Explorer,
 * plus runtime validation of untrusted URL query values. Kept framework-
 * agnostic (no Next.js import) so it can be unit-tested directly and
 * reused from any route handler or UI.
 */

import type { GmpObservation, IpoStatus, IpoSummary, OfferingType, PriceBandRevision } from "./ipo";

export const DEFAULT_PAGE_SIZE = 10;
export const MIN_PAGE_SIZE = 1;
export const MAX_PAGE_SIZE = 50;
export const MAX_SEARCH_LENGTH = 100;

export type ExplorerSortField = "name" | "openDate" | "closeDate";
export type SortDirection = "asc" | "desc";

export interface IpoExplorerQuery {
  offeringType: OfferingType | "all";
  status: IpoStatus | "all";
  search: string;
  sortBy: ExplorerSortField;
  sortDirection: SortDirection;
  page: number;
  pageSize: number;
}

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

const VALID_OFFERING_TYPES: ReadonlySet<string> = new Set<OfferingType>(["mainboard", "sme"]);
const VALID_STATUSES: ReadonlySet<string> = new Set<IpoStatus>(["draft", "open", "closed", "listed"]);
const VALID_SORT_FIELDS: ReadonlySet<string> = new Set<ExplorerSortField>([
  "name",
  "openDate",
  "closeDate",
]);

/** A single raw query value, as Next.js's `searchParams` prop supplies it. */
type RawParamValue = string | string[] | undefined;
export type RawExplorerParams = Record<string, RawParamValue>;

function firstValue(value: RawParamValue): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Only an unsigned, plain-decimal integer literal is accepted — no exponents, no decimals, no trailing garbage. */
const STRICT_INTEGER = /^\d{1,15}$/;

/**
 * Validates a query value as a plain integer. `Number.parseInt` would
 * silently truncate "2junk" to 2 and "5e1" to 5 (stopping at the first
 * character it can't parse) — both are rejected here instead, falling back
 * to `fallback`, since a value that merely looks numeric at the start is
 * not the same as a value that *is* a valid integer.
 */
function parseStrictInt(value: string | undefined, fallback: number, min: number, max: number): number {
  if (value === undefined || !STRICT_INTEGER.test(value)) return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) return fallback;
  if (parsed < min) return min;
  if (parsed > max) return max;
  return parsed;
}

/**
 * Validates and normalizes untrusted URL query values into a safe
 * `IpoExplorerQuery`. Every field has a defined fallback — no invalid or
 * unexpected input can produce an unvalidated value downstream.
 */
export function parseExplorerQuery(raw: RawExplorerParams): IpoExplorerQuery {
  const offeringTypeRaw = firstValue(raw.offeringType);
  const statusRaw = firstValue(raw.status);
  const sortByRaw = firstValue(raw.sortBy);
  const sortDirectionRaw = firstValue(raw.sortDirection);
  const searchRaw = firstValue(raw.search);

  return {
    offeringType:
      offeringTypeRaw !== undefined && VALID_OFFERING_TYPES.has(offeringTypeRaw)
        ? (offeringTypeRaw as OfferingType)
        : "all",
    status:
      statusRaw !== undefined && VALID_STATUSES.has(statusRaw) ? (statusRaw as IpoStatus) : "all",
    search: normalizeSearch(searchRaw),
    sortBy:
      sortByRaw !== undefined && VALID_SORT_FIELDS.has(sortByRaw)
        ? (sortByRaw as ExplorerSortField)
        : "openDate",
    sortDirection: sortDirectionRaw === "asc" ? "asc" : "desc",
    page: parseStrictInt(firstValue(raw.page), 1, 1, 100_000),
    pageSize: parseStrictInt(firstValue(raw.pageSize), DEFAULT_PAGE_SIZE, MIN_PAGE_SIZE, MAX_PAGE_SIZE),
  };
}

/**
 * Trims and collapses internal whitespace, then caps length so an
 * arbitrarily long query string (crafted or pasted directly into the URL)
 * can't be carried through unbounded into search/filter logic or storage.
 * Truncating (rather than rejecting outright) keeps a slightly-too-long
 * but otherwise reasonable search term usable.
 */
function normalizeSearch(raw: string | undefined): string {
  const normalized = (raw ?? "").trim().replace(/\s+/g, " ");
  return normalized.slice(0, MAX_SEARCH_LENGTH);
}

/** Serializes a query back into URL search params, omitting default values for cleaner links. */
export function explorerQueryToSearchParams(
  query: Partial<IpoExplorerQuery>,
): URLSearchParams {
  const params = new URLSearchParams();
  if (query.offeringType && query.offeringType !== "all") params.set("offeringType", query.offeringType);
  if (query.status && query.status !== "all") params.set("status", query.status);
  if (query.search) params.set("search", query.search);
  if (query.sortBy && query.sortBy !== "openDate") params.set("sortBy", query.sortBy);
  if (query.sortDirection && query.sortDirection !== "desc") params.set("sortDirection", query.sortDirection);
  if (query.page && query.page !== 1) params.set("page", String(query.page));
  if (query.pageSize && query.pageSize !== DEFAULT_PAGE_SIZE) params.set("pageSize", String(query.pageSize));
  return params;
}

export function filterIpos(ipos: readonly IpoSummary[], query: IpoExplorerQuery): IpoSummary[] {
  const needle = query.search.toLowerCase();
  return ipos.filter((ipo) => {
    if (query.offeringType !== "all" && ipo.offeringType !== query.offeringType) return false;
    if (query.status !== "all" && ipo.status !== query.status) return false;
    if (needle.length > 0 && !ipo.name.toLowerCase().includes(needle)) return false;
    return true;
  });
}

/**
 * Sorts deterministically. A missing/undefined value for the chosen field
 * always sorts after every defined value, regardless of direction, so
 * genuinely unannounced dates never jump to the top of a descending sort.
 * Ties (including identical dates) break by `id` ascending, so the result
 * never depends on input array order or engine-specific sort stability.
 */
/**
 * Compares two possibly-missing string values for a deterministic sort: a
 * missing value always sorts after every defined value, regardless of
 * `direction`; equal or missing-vs-missing values fall through to the
 * caller's own tiebreaker via a return of `0`.
 */
export function compareOptionalStrings(
  a: string | undefined,
  b: string | undefined,
  direction: SortDirection,
): number {
  const dir = direction === "asc" ? 1 : -1;
  if (a === undefined && b === undefined) return 0;
  if (a === undefined) return 1;
  if (b === undefined) return -1;
  if (a === b) return 0;
  return a < b ? -1 * dir : 1 * dir;
}

export function sortIpos(
  ipos: readonly IpoSummary[],
  sortBy: ExplorerSortField,
  direction: SortDirection,
): IpoSummary[] {
  return [...ipos].sort((a, b) => {
    const primary = compareOptionalStrings(a[sortBy], b[sortBy], direction);
    return primary !== 0 ? primary : a.id.localeCompare(b.id);
  });
}

export function paginate<T>(items: readonly T[], page: number, pageSize: number): PagedResult<T> {
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    page: safePage,
    pageSize,
    totalItems,
    totalPages,
  };
}

/**
 * Parses an ISO-8601 timestamp to its absolute instant (epoch ms). Returns
 * `undefined` for anything that doesn't parse to a real instant, so callers
 * can apply an explicit, deterministic policy for invalid input rather than
 * letting `NaN` silently propagate into a comparison.
 */
function parseInstant(value: string): number | undefined {
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : undefined;
}

/**
 * Compares two ISO-8601 timestamps by their actual UTC instant, not by
 * lexicographic string order. String order only happens to match
 * chronological order when every timestamp shares the same UTC offset;
 * e.g. "2026-01-01T04:00:00+05:30" (= 2025-12-31T22:30Z) is actually
 * *before* "2026-01-01T03:30:00+00:00" (= 2026-01-01T03:30Z), but the
 * reverse is true by plain string comparison. A timestamp that fails to
 * parse is treated as invalid and always sorts after every valid one,
 * regardless of direction — the same deterministic policy
 * `compareOptionalStrings` uses for a missing value, applied here to a
 * value that is present but malformed.
 */
export function compareInstants(a: string, b: string, direction: SortDirection): number {
  const aMs = parseInstant(a);
  const bMs = parseInstant(b);
  if (aMs === undefined && bMs === undefined) return 0;
  if (aMs === undefined) return 1;
  if (bMs === undefined) return -1;
  if (aMs === bMs) return 0;
  const dir = direction === "asc" ? 1 : -1;
  return aMs < bMs ? -1 * dir : 1 * dir;
}

/**
 * Sorts GMP observations chronologically (oldest first) by each point's own
 * `observedAt` — present whether or not a value was available, so an
 * unavailable observation keeps its real temporal position instead of being
 * relocated to the end. A sequence available -> unavailable -> available
 * stays in that order, and the chart renders the gap where it actually
 * belongs. Duplicate timestamps, and timestamps that fail to parse, break
 * ties deterministically by original array position (stable), so the
 * result never depends on engine-specific sort stability and is
 * reproducible from the same input every time.
 */
export function sortGmpHistoryChronologically(
  observations: readonly GmpObservation[],
): GmpObservation[] {
  return observations
    .map((obs, index) => ({ obs, index }))
    .sort((a, b) => {
      const primary = compareInstants(a.obs.observedAt, b.obs.observedAt, "asc");
      return primary !== 0 ? primary : a.index - b.index;
    })
    .map(({ obs }) => obs);
}

/**
 * Selects the most recent price-band revision by its own validated
 * `revisedAt` timestamp — never by array position, so callers can't be
 * fooled by an out-of-order or unsorted `bands` array. A revision whose
 * `revisedAt` fails to parse is excluded from candidacy entirely (an
 * unvalidated timestamp must never win "latest" by default); if every
 * revision is invalid, or the array is empty, returns `undefined` so the
 * caller can show an explicit "not yet announced"-style fallback instead
 * of silently picking something unverified. Ties (identical valid
 * timestamps) break by `revisionId` descending — a second, explicit,
 * array-order-independent key — so the result is still deterministic.
 */
export function selectLatestPriceBand(
  bands: readonly PriceBandRevision[],
): PriceBandRevision | undefined {
  const valid = bands.filter((band) => parseInstant(band.revisedAt) !== undefined);
  if (valid.length === 0) return undefined;
  return valid.reduce((latest, candidate) => {
    const cmp = compareInstants(candidate.revisedAt, latest.revisedAt, "asc");
    if (cmp > 0) return candidate;
    if (cmp < 0) return latest;
    return candidate.revisionId > latest.revisionId ? candidate : latest;
  });
}
