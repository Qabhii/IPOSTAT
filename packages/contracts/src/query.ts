/**
 * Pure, dependency-free filter/sort/pagination logic for the IPO Explorer,
 * plus runtime validation of untrusted URL query values. Kept framework-
 * agnostic (no Next.js import) so it can be unit-tested directly and
 * reused from any route handler or UI.
 */

import type { GmpObservation, IpoStatus, IpoSummary, OfferingType } from "./ipo";
import type { Observation } from "./money";

export const DEFAULT_PAGE_SIZE = 10;
export const MIN_PAGE_SIZE = 1;
export const MAX_PAGE_SIZE = 50;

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

function parsePositiveInt(value: string | undefined, fallback: number, min: number, max: number): number {
  if (value === undefined) return fallback;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) return fallback;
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
    search: (searchRaw ?? "").trim().replace(/\s+/g, " "),
    sortBy:
      sortByRaw !== undefined && VALID_SORT_FIELDS.has(sortByRaw)
        ? (sortByRaw as ExplorerSortField)
        : "openDate",
    sortDirection: sortDirectionRaw === "asc" ? "asc" : "desc",
    page: parsePositiveInt(firstValue(raw.page), 1, 1, 100_000),
    pageSize: parsePositiveInt(firstValue(raw.pageSize), DEFAULT_PAGE_SIZE, MIN_PAGE_SIZE, MAX_PAGE_SIZE),
  };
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
 * Sorts GMP observations chronologically (oldest first) for history
 * display. Unavailable observations (no `observedAt`) sort last. Duplicate
 * timestamps break ties by original array position, so the order never
 * depends on engine-specific sort stability and is reproducible from the
 * same input every time.
 */
export function sortGmpHistoryChronologically(
  observations: readonly GmpObservation[],
): GmpObservation[] {
  return observations
    .map((obs, index) => ({ obs, index }))
    .sort((a, b) => {
      const primary = compareOptionalStrings(observedAtOf(a.obs.gmp), observedAtOf(b.obs.gmp), "asc");
      return primary !== 0 ? primary : a.index - b.index;
    })
    .map(({ obs }) => obs);
}

function observedAtOf<T>(observation: Observation<T>): string | undefined {
  return observation.status === "available" ? observation.observedAt : undefined;
}
