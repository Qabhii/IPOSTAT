import Link from "next/link";
import {
  filterIpos,
  paginate,
  parseExplorerQuery,
  sortIpos,
  SYNTHETIC_IPOS,
  type RawExplorerParams,
} from "@ipo-stat/contracts";
import { Badge, DataTable, Pagination, SyntheticDataBadge } from "@ipo-stat/ui";
import { IpoFilterBar } from "@/components/ipos/IpoFilterBar";
import { IpoSearchForm } from "@/components/ipos/IpoSearchForm";
import { SortableHeader } from "@/components/ipos/SortableHeader";
import { buildExplorerHref } from "@/components/ipos/explorerLinks";
import { PageContainer } from "@/components/PageContainer";

export default async function IpoExplorerPage({
  searchParams,
}: {
  searchParams: Promise<RawExplorerParams>;
}) {
  const raw = await searchParams;
  const query = parseExplorerQuery(raw);

  const filtered = filterIpos(SYNTHETIC_IPOS, query);
  const sorted = sortIpos(filtered, query.sortBy, query.sortDirection);
  const paged = paginate(sorted, query.page, query.pageSize);

  return (
    <PageContainer>
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-slate-900">IPO Explorer</h1>
        <SyntheticDataBadge />
      </div>
      <p className="max-w-2xl text-sm text-slate-600">
        Browse synthetic Mainboard and SME offerings by category and status. Every
        figure here is invented demo data for interface review only.
      </p>

      <IpoFilterBar query={query} />
      <IpoSearchForm query={query} />

      <DataTable
        caption="IPO list, filtered and sorted"
        emptyMessage="No IPOs match these filters."
        rows={paged.items}
        rowKey={(ipo) => ipo.id}
        columns={[
          {
            key: "name",
            header: <SortableHeader query={query} field="name" label="Name" />,
            render: (ipo) => (
              <Link
                href={`/ipos/${ipo.id}`}
                className="font-medium text-brand-800 underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
              >
                {ipo.name}
              </Link>
            ),
          },
          {
            key: "offeringType",
            header: "Category",
            render: (ipo) => <Badge tone="info">{ipo.offeringType.toUpperCase()}</Badge>,
          },
          {
            key: "status",
            header: "Status",
            render: (ipo) => <span className="capitalize">{ipo.status === "draft" ? "upcoming" : ipo.status}</span>,
          },
          {
            key: "openDate",
            header: <SortableHeader query={query} field="openDate" label="Open" />,
            render: (ipo) => ipo.openDate,
          },
          {
            key: "closeDate",
            header: <SortableHeader query={query} field="closeDate" label="Close" />,
            render: (ipo) => ipo.closeDate,
          },
        ]}
      />

      <Pagination
        page={paged.page}
        totalPages={paged.totalPages}
        buildHref={(page) => buildExplorerHref(query, { page })}
      />
    </div>
    </PageContainer>
  );
}
