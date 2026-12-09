import { FilterBar, type FilterGroup } from "@ipo-stat/ui";
import type { IpoExplorerQuery, IpoStatus, OfferingType } from "@ipo-stat/contracts";
import { buildExplorerHref } from "./explorerLinks";

const OFFERING_TYPES: Array<{ value: OfferingType | "all"; label: string }> = [
  { value: "all", label: "All" },
  { value: "mainboard", label: "Mainboard" },
  { value: "sme", label: "SME" },
];

const STATUSES: Array<{ value: IpoStatus | "all"; label: string }> = [
  { value: "all", label: "All" },
  { value: "draft", label: "Upcoming" },
  { value: "open", label: "Open" },
  { value: "closed", label: "Closed" },
  { value: "listed", label: "Listed" },
];

export function IpoFilterBar({ query }: { query: IpoExplorerQuery }) {
  const groups: FilterGroup[] = [
    {
      legend: "Category",
      options: OFFERING_TYPES.map(({ value, label }) => ({
        label,
        href: buildExplorerHref(query, { offeringType: value, page: 1 }),
        active: query.offeringType === value,
      })),
    },
    {
      legend: "Status",
      options: STATUSES.map(({ value, label }) => ({
        label,
        href: buildExplorerHref(query, { status: value, page: 1 }),
        active: query.status === value,
      })),
    },
  ];

  return <FilterBar groups={groups} />;
}
