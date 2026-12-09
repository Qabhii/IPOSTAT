import {
  explorerQueryToSearchParams,
  type ExplorerSortField,
  type IpoExplorerQuery,
  type SortDirection,
} from "@ipo-stat/contracts";

/** Builds an `/ipos` href from the current query with the given fields overridden. */
export function buildExplorerHref(current: IpoExplorerQuery, overrides: Partial<IpoExplorerQuery>): string {
  const merged = { ...current, ...overrides };
  const qs = explorerQueryToSearchParams(merged).toString();
  return qs ? `/ipos?${qs}` : "/ipos";
}

/**
 * Clicking a column header toggles direction if it's already the active
 * sort field, otherwise starts a new sort ascending. Always resets to
 * page 1, since the result set under the cursor changes.
 */
export function buildSortHref(current: IpoExplorerQuery, field: ExplorerSortField): string {
  const nextDirection: SortDirection =
    current.sortBy === field && current.sortDirection === "asc" ? "desc" : "asc";
  return buildExplorerHref(current, { sortBy: field, sortDirection: nextDirection, page: 1 });
}

/** A visible sort-direction indicator for a column header, or "" if this field isn't the active sort. */
export function sortIndicator(current: IpoExplorerQuery, field: ExplorerSortField): string {
  if (current.sortBy !== field) return "";
  return current.sortDirection === "asc" ? " ▲" : " ▼";
}
