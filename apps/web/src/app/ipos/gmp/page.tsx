import type { Metadata } from "next";
import Link from "next/link";
import { parseExplorerQuery, type RawExplorerParams } from "@ipo-stat/contracts";
import { Badge, DataTable, FilterBar, Pagination } from "@ipo-stat/ui";
import { ExplorerHeader } from "@/components/ipos/ExplorerHeader";
import { PageContainer } from "@/components/PageContainer";
import { GMP_DISCLAIMER, MissingValue, SHORT_STATE, SourceAttribution } from "@/components/research/ResearchStates";
import { researchClient } from "@/lib/research/client";
import { formatGmpAmount, formatInstantIst, formatPercent, formatRupees, STATUS_LABELS } from "@/lib/research/format";

export const metadata: Metadata = {
  title: "IPO GMP",
  description: "Latest unofficial grey market premium for Indian Mainboard and SME IPOs, with reading times and source attribution.",
};

const PAGE_SIZE = 25;

function hrefFor(board: "all" | "mainboard" | "sme", page = 1): string {
  const params = new URLSearchParams();
  if (board !== "all") params.set("offeringType", board);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `/ipos/gmp?${qs}` : "/ipos/gmp";
}

const linkClass =
  "inline-flex min-h-6 items-center font-medium text-brand-800 underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700";

/**
 * GMP tab: IPOs with a current GMP reading, highest comparable reading
 * (percentage of the cap price) first. Records without a percentage are
 * listed after those with one; nothing is ranked on amount alone.
 */
export default async function GmpPage({ searchParams }: { searchParams: Promise<RawExplorerParams> }) {
  const query = parseExplorerQuery(await searchParams);
  const board = query.offeringType;
  const result = await researchClient().catalogue({
    board: board === "all" ? undefined : board,
    hasGmp: true,
    sort: "gmpPercent",
    dir: "desc",
    page: query.page,
    pageSize: PAGE_SIZE,
  });
  const sourceMeta = result.ok ? result.value.source : { providerName: "Source", attributionUrl: "https://ipostat.invalid" };
  const emptyMessage = result.ok
    ? "No IPO in the current window has a reported GMP."
    : SHORT_STATE[result.failure === "not-found" ? "invalid-response" : result.failure];

  return (
    <>
      <ExplorerHeader
        active="/ipos/gmp"
        title="Grey market premium"
        intro="Latest reported GMP for current IPOs, ranked by premium as a percentage of the cap price, with the time of each reading."
      />
      <PageContainer>
        <div className="space-y-6">
          <section aria-label="Filter" className="rounded-lg border border-paper-300 bg-white p-5 shadow-sm sm:p-6">
            <FilterBar
              groups={[
                {
                  legend: "Category",
                  options: (["all", "mainboard", "sme"] as const).map((value) => ({
                    label: value === "all" ? "All" : value === "sme" ? "SME" : "Mainboard",
                    href: hrefFor(value),
                    active: board === value,
                  })),
                },
              ]}
            />
          </section>

          <section aria-labelledby="gmp-results-heading" className="rounded-lg border border-paper-300 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="gmp-results-heading" className="font-display text-2xl font-semibold text-ink-950">
                Latest GMP
              </h2>
              <p className="text-xs text-ink-600">Unofficial · not a listing-price prediction</p>
            </div>
            <DataTable
              caption="IPOs by latest GMP as a percentage of the cap price"
              emptyMessage={emptyMessage}
              rows={result.ok ? result.value.data : []}
              rowKey={(r) => r.id}
              columns={[
                {
                  key: "ipo",
                  header: "IPO",
                  render: (r) => (
                    <Link href={`/ipos/${r.id}`} className={`${linkClass} min-w-[10rem]`}>
                      {r.name}
                    </Link>
                  ),
                },
                { key: "board", header: "Category", render: (r) => <Badge tone="info">{r.board === "sme" ? "SME" : "Mainboard"}</Badge> },
                { key: "status", header: "Status", render: (r) => STATUS_LABELS[r.status] },
                {
                  key: "gmp",
                  header: "GMP",
                  align: "right",
                  render: (r) => <span className="whitespace-nowrap font-semibold text-ink-950">{formatGmpAmount(r.gmp!)}</span>,
                },
                {
                  key: "pct",
                  header: "GMP %",
                  align: "right",
                  render: (r) => (r.gmp!.percentage === null ? <MissingValue /> : <span className="whitespace-nowrap">{formatPercent(r.gmp!.percentage)}</span>),
                },
                {
                  key: "price",
                  header: "Issue / cap price",
                  align: "right",
                  render: (r) => {
                    const price = r.issuePricePaise ?? r.priceBand?.maxPaise ?? null;
                    return price === null ? <MissingValue label="Not announced" /> : <span className="whitespace-nowrap">{formatRupees(price)}</span>;
                  },
                },
                {
                  key: "reported",
                  header: "Reported",
                  render: (r) =>
                    r.gmp!.observedAt ? <span className="whitespace-nowrap">{formatInstantIst(r.gmp!.observedAt)}</span> : <MissingValue label="Time not published" />,
                },
                {
                  key: "source",
                  header: "Source",
                  render: (r) => (
                    <a href={r.provenance.sourceUrl ?? sourceMeta.attributionUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
                      {sourceMeta.providerName}
                      <span className="sr-only"> page for {r.name} (opens in a new tab)</span>
                    </a>
                  ),
                },
              ]}
            />
            {result.ok ? (
              <div className="mt-5 space-y-4 border-t border-paper-200 pt-5">
                <Pagination page={result.value.page.page} totalPages={result.value.page.totalPages} buildHref={(page) => hrefFor(board, page)} />
                <SourceAttribution source={result.value.source} />
              </div>
            ) : null}
            <p className="mt-4 text-xs leading-relaxed text-ink-600">
              {GMP_DISCLAIMER} Day-wise GMP history is on each IPO&rsquo;s research page.
            </p>
          </section>
        </div>
      </PageContainer>
    </>
  );
}
