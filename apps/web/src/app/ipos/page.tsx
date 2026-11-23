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
import { IPOGuruGMPWidget } from "@/components/ipos/IPOGuruGMPWidget";
import { isIpoGuruWidgetEnabled } from "@/components/ipos/ipoGuruWidget";
import { PageContainer } from "@/components/PageContainer";
import { formatCalendarDate, formatStatus } from "@/lib/format";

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

  const firstShown = paged.totalItems === 0 ? 0 : (paged.page - 1) * paged.pageSize + 1;
  const lastShown = Math.min(paged.page * paged.pageSize, paged.totalItems);

  return (
    <>
      <header className="bg-ink-950 text-paper-50">
        <div className="mx-auto max-w-page px-4 pb-10 pt-10 sm:px-6 lg:px-8">
          <p className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-ink-200">
            <span aria-hidden="true" className="h-px w-10 bg-brand-400" />
            Mainboard &amp; SME
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
            <h1 className="font-display text-4xl font-semibold leading-tight">IPO Explorer</h1>
            <SyntheticDataBadge />
          </div>
          <p className="mt-3 max-w-2xl text-ink-200">
            Browse synthetic Mainboard and SME offerings by category and status. Every figure in the
            IPO table is invented demo data for interface review only.
          </p>
        </div>
      </header>

      <PageContainer>
        <div className="space-y-6">
          <section
            aria-label="Filter and search"
            className="space-y-5 rounded-lg border border-paper-300 bg-white p-5 shadow-sm sm:p-6"
          >
            <IpoFilterBar query={query} />
            <IpoSearchForm query={query} />
          </section>

          <section
            aria-labelledby="results-heading"
            className="rounded-lg border border-paper-300 bg-white p-5 shadow-sm sm:p-6"
          >
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="results-heading" className="font-display text-2xl font-semibold text-ink-950">
                IPOs
              </h2>
              <p className="text-sm text-ink-600" aria-live="polite">
                {paged.totalItems === 0
                  ? "No matching IPOs"
                  : `Showing ${firstShown}–${lastShown} of ${paged.totalItems}`}
              </p>
            </div>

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
                      className="inline-block min-w-[11rem] font-medium text-brand-800 underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
                    >
                      {ipo.name}
                    </Link>
                  ),
                },
                {
                  key: "offeringType",
                  header: "Category",
                  render: (ipo) => (
                    <Badge tone="info">{ipo.offeringType === "sme" ? "SME" : "Mainboard"}</Badge>
                  ),
                },
                {
                  key: "status",
                  header: "Status",
                  render: (ipo) => formatStatus(ipo.status),
                },
                {
                  key: "openDate",
                  header: <SortableHeader query={query} field="openDate" label="Open" />,
                  render: (ipo) => <span className="whitespace-nowrap">{formatCalendarDate(ipo.openDate)}</span>,
                },
                {
                  key: "closeDate",
                  header: <SortableHeader query={query} field="closeDate" label="Close" />,
                  render: (ipo) => <span className="whitespace-nowrap">{formatCalendarDate(ipo.closeDate)}</span>,
                },
              ]}
            />

            <div className="mt-5 border-t border-paper-200 pt-5">
              <Pagination
                page={paged.page}
                totalPages={paged.totalPages}
                buildHref={(page) => buildExplorerHref(query, { page })}
              />
            </div>
          </section>

          <section
            aria-labelledby="live-gmp-heading"
            className="rounded-lg border border-paper-300 bg-white p-5 shadow-sm sm:p-6"
          >
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,480px)_minmax(0,1fr)]">
              <div className="lg:order-2">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-ink-600">
                  Third-party · Unofficial
                </p>
                <h2 id="live-gmp-heading" className="mt-2 font-display text-2xl font-semibold text-ink-950">
                  Live grey market premium
                </h2>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-600">
                  This panel is real, provider-hosted data from IPO Guru, unlike the synthetic table
                  above. IPO STAT displays it unchanged and does not store, verify or combine it with
                  its own figures. Grey market premium is an informal, unregulated indication that
                  often changes and has no fixed relationship with listing prices.
                </p>
              </div>
              <div className="lg:order-1">
                <IPOGuruGMPWidget enabled={isIpoGuruWidgetEnabled(process.env)} type="all" rows={8} theme="light" />
              </div>
            </div>
          </section>
        </div>
      </PageContainer>
    </>
  );
}
