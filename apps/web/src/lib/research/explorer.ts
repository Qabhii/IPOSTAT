import type { IpoExplorerQuery } from "@ipo-stat/contracts";
import type { CatalogueRequest } from "./client";

/** Maps the Explorer URL contract onto the research API ("draft" is the Upcoming filter). */
export function toCatalogueRequest(query: IpoExplorerQuery): CatalogueRequest {
  return {
    board: query.offeringType === "all" ? undefined : query.offeringType,
    status: query.status === "all" ? undefined : query.status === "draft" ? "upcoming" : query.status,
    search: query.search || undefined,
    sort: query.sortBy,
    dir: query.sortDirection,
    page: query.page,
    pageSize: query.pageSize,
  };
}
