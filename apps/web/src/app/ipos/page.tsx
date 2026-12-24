import type { Metadata } from "next";
import Link from "next/link";
import { parseExplorerQuery, type RawExplorerParams } from "@ipo-stat/contracts";
import { Badge, DataTable, Pagination } from "@ipo-stat/ui";
import { ExplorerHeader } from "@/components/ipos/ExplorerHeader";
import { IpoCardList } from "@/components/ipos/IpoCardList";
import { IpoFilterBar } from "@/components/ipos/IpoFilterBar";
import { IpoSearchForm } from "@/components/ipos/IpoSearchForm";
import { ListingDate } from "@/components/ipos/ListingDate";
import { SortableHeader } from "@/components/ipos/SortableHeader";
import { buildExplorerHref, buildSortHref, sortIndicator } from "@/components/ipos/explorerLinks";
import { PageContainer } from "@/components/PageContainer";
import {
  MISSING_NOTE,
  MissingValue,
  SHORT_STATE,
  SourceAttribution,
} from "@/components/research/ResearchStates";
import { researchClient } from "@/lib/research/client";
import { toCatalogueRequest } from "@/lib/research/explorer";
import { formatCrore, formatDate, formatPriceBand, formatRupees, STATUS_LABELS } from "@/lib/research/format";

function cellOrMissing(value: string | null, label?: string) {
  return value === null ? <MissingValue {...(label ? { label } : {})} /> : <span className="whitespace-nowrap">{value}</span>;
}

export const metadata: Metadata = {
  title: "IPO Explorer",
  description: "Browse Indian Mainboard and SME IPOs by category, status and name.",
};

export default async function IpoExplorerPage({ searchParams }: { searchParams: Promise<RawExplorerParams> }) {
  const query = parseExplorerQuery(await searchParams);
  const result = await researchClient().catalogue(toCatalogueRequest(query));
  const emptyMessage = result.ok
    ? "No IPOs match these filters."
    : SHORT_STATE[result.failure === "not-found" ? "invalid-response" : result.failure];

  return (
    <>
      <ExplorerHeader
        active="/ipos"
        title="IPO Explorer"
        intro="Indian Mainboard and SME IPOs, read from the offer documents companies file with SEBI."
      />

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
              {result.ok ? (
                <p className="text-sm text-ink-600" aria-live="polite">
                  {result.value.page.totalItems === 0
                    ? "No matching IPOs"
                    : `Showing ${(result.value.page.page - 1) * result.value.page.pageSize + 1}–${
                        (result.value.page.page - 1) * result.value.page.pageSize + result.value.data.length
                      } of ${result.value.page.totalItems}`}
                </p>
              ) : null}
            </div>

            {
              <>
                <div className="hidden md:block">
                  <DataTable
                    caption="IPO list, filtered and sorted"
                    emptyMessage={emptyMessage}
                    rows={result.ok ? result.value.data : []}
                    rowKey={(ipo) => ipo.id}
                    columns={[
                      {
                        key: "name",
                        header: <SortableHeader query={query} field="name" label="Name" />,
                        render: (ipo) => (
                          <Link
                            href={`/ipos/${ipo.id}`}
                            className="inline-flex min-h-6 min-w-[11rem] items-center font-medium text-brand-800 underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
                          >
                            {ipo.name}
                          </Link>
                        ),
                      },
                      {
                        key: "board",
                        header: "Category",
                        render: (ipo) => <Badge tone="info">{ipo.board === "sme" ? "SME" : "Mainboard"}</Badge>,
                      },
                      { key: "status", header: "Status", render: (ipo) => STATUS_LABELS[ipo.status] },
                      {
                        key: "openDate",
                        header: <SortableHeader query={query} field="openDate" label="Open" />,
                        render: (ipo) => cellOrMissing(formatDate(ipo.openDate), "Not announced"),
                      },
                      {
                        key: "closeDate",
                        header: <SortableHeader query={query} field="closeDate" label="Close" />,
                        render: (ipo) => cellOrMissing(formatDate(ipo.closeDate), "Not announced"),
                      },
                      {
                        key: "priceBand",
                        header: "Price band",
                        render: (ipo) => cellOrMissing(formatPriceBand(ipo.priceBand), "Not announced"),
                      },
                      {
                        key: "lotSize",
                        header: "Lot size",
                        render: (ipo) =>
                          cellOrMissing(ipo.lotSize === null ? null : `${ipo.lotSize.toLocaleString("en-IN")} shares`, "Not announced"),
                      },
                      {
                        key: "issueSize",
                        header: "Issue size",
                        render: (ipo) => cellOrMissing(ipo.issueSizeCrore === null ? null : formatCrore(ipo.issueSizeCrore)),
                      },
                      {
                        key: "issuePrice",
                        header: "Issue price",
                        render: (ipo) => cellOrMissing(ipo.issuePricePaise === null ? null : formatRupees(ipo.issuePricePaise), "Not fixed yet"),
                      },
                      {
                        key: "listing",
                        header: "Listing",
                        render: (ipo) => <ListingDate ipo={ipo} />,
                      },
                    ]}
                  />
                </div>
                <div className="md:hidden">
                  <nav aria-label="Sort IPOs" className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                    <span className="text-ink-600">Sort:</span>
                    {(
                      [
                        ["openDate", "Open date"],
                        ["closeDate", "Close date"],
                        ["name", "Name"],
                      ] as const
                    ).map(([field, label]) => (
                      <Link
                        key={field}
                        href={buildSortHref(query, field)}
                        aria-current={query.sortBy === field ? "true" : undefined}
                        className={`inline-flex min-h-6 items-center underline-offset-2 hover:underline ${query.sortBy === field ? "font-semibold text-ink-950" : "text-brand-800"}`}
                      >
                        {label}
                        {sortIndicator(query, field)}
                      </Link>
                    ))}
                  </nav>
                  <IpoCardList rows={result.ok ? result.value.data : []} emptyMessage={emptyMessage} />
                </div>

                <div className="mt-5 space-y-4 border-t border-paper-200 pt-5">
                  {result.ok ? (
                    <>
                      <Pagination
                        page={result.value.page.page}
                        totalPages={result.value.page.totalPages}
                        buildHref={(page) => buildExplorerHref(query, { page })}
                      />
                      <SourceAttribution source={result.value.source} />
                    </>
                  ) : null}
                  <p className="text-xs leading-relaxed text-ink-600">{MISSING_NOTE}</p>
                </div>
              </>
            }
          </section>

        </div>
      </PageContainer>
    </>
  );
}
