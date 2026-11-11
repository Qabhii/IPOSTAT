import { Button, SearchInput } from "@ipo-stat/ui";
import type { IpoExplorerQuery } from "@ipo-stat/contracts";

/**
 * A plain GET form so search works without client JS and results stay
 * linkable. Hidden fields preserve the other active filters/sort so
 * submitting a new search doesn't silently reset them; page is
 * intentionally not preserved, since a new search should start at page 1.
 */
export function IpoSearchForm({ query }: { query: IpoExplorerQuery }) {
  return (
    <form method="get" action="/ipos" className="flex flex-wrap items-end gap-2">
      {query.offeringType !== "all" && (
        <input type="hidden" name="offeringType" value={query.offeringType} />
      )}
      {query.status !== "all" && <input type="hidden" name="status" value={query.status} />}
      {query.sortBy !== "openDate" && <input type="hidden" name="sortBy" value={query.sortBy} />}
      {query.sortDirection !== "desc" && (
        <input type="hidden" name="sortDirection" value={query.sortDirection} />
      )}
      <SearchInput
        name="search"
        label="Search by name"
        defaultValue={query.search}
        placeholder="e.g. Demo Mainboard"
      />
      <Button type="submit" variant="secondary">
        Search
      </Button>
    </form>
  );
}
