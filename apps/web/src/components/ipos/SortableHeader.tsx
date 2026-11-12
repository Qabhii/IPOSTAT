import type { ExplorerSortField, IpoExplorerQuery } from "@ipo-stat/contracts";
import { buildSortHref, sortIndicator } from "./explorerLinks";

export function SortableHeader({
  query,
  field,
  label,
}: {
  query: IpoExplorerQuery;
  field: ExplorerSortField;
  label: string;
}) {
  const active = query.sortBy === field;
  const nextDirectionLabel = active && query.sortDirection === "asc" ? "descending" : "ascending";
  const currentLabel = active ? (query.sortDirection === "asc" ? "ascending" : "descending") : "not sorted";

  return (
    <a
      href={buildSortHref(query, field)}
      className="inline-flex min-h-6 items-center gap-1 hover:text-brand-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
      aria-label={`Sort by ${label}, currently ${currentLabel}. Click to sort ${nextDirectionLabel}.`}
    >
      {label}
      <span aria-hidden="true">{sortIndicator(query, field)}</span>
    </a>
  );
}
