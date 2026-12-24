import Link from "next/link";
import type { ResearchCatalogue, ResearchIpo } from "@ipo-stat/contracts";
import { DataTable } from "@ipo-stat/ui";
import { MissingValue, SHORT_STATE } from "@/components/research/ResearchStates";
import { researchClient, type CatalogueRequest, type ResearchResult } from "@/lib/research/client";
import { formatCrore, formatDate, formatPercent, formatPriceBand, formatRupees } from "@/lib/research/format";

const ROWS = 4;

const linkClass =
  "inline-flex min-h-6 items-center rounded-sm font-medium text-ink-900 underline-offset-2 hover:text-brand-800 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700";

type Column = { key: string; header: string; align?: "right"; render: (ipo: ResearchIpo) => React.ReactNode };

const ipoColumn: Column = {
  key: "ipo",
  header: "IPO",
  render: (ipo) => (
    <span className="flex flex-col">
      <Link href={`/ipos/${ipo.id}`} className={linkClass}>
        {ipo.name}
      </Link>
      <span className="text-xs text-ink-600">
        {ipo.board === "sme" ? "SME" : "Mainboard"} · {formatPriceBand(ipo.priceBand) ?? "Price band not announced"}
      </span>
    </span>
  ),
};

interface Panel {
  id: string;
  title: string;
  href: string;
  request: CatalogueRequest;
  empty: string;
  columns: Column[];
}

const PANELS: Panel[] = [
  {
    id: "activity-open",
    title: "Open now",
    href: "/ipos?status=open",
    request: { status: "open", sort: "closeDate", dir: "asc", pageSize: ROWS },
    empty: "No IPO is open for bidding today.",
    columns: [
      ipoColumn,
      { key: "closes", header: "Closes", render: (i) => formatDate(i.closeDate) ?? <MissingValue /> },
      { key: "lot", header: "Lot", align: "right", render: (i) => (i.lotSize === null ? <MissingValue /> : `${i.lotSize}`) },
      { key: "size", header: "Issue size", align: "right", render: (i) => (i.issueSizeCrore === null ? <MissingValue /> : formatCrore(i.issueSizeCrore)) },
    ],
  },
  {
    id: "activity-upcoming",
    title: "Opening soon",
    href: "/ipos?status=draft",
    request: { status: "upcoming", sort: "openDate", dir: "asc", pageSize: ROWS },
    empty: "No upcoming IPO announced.",
    columns: [
      ipoColumn,
      { key: "opens", header: "Opens", render: (i) => formatDate(i.openDate) ?? <MissingValue label="Not announced" /> },
      { key: "closes", header: "Closes", align: "right", render: (i) => formatDate(i.closeDate) ?? <MissingValue label="Not announced" /> },
    ],
  },
  {
    id: "activity-closed",
    title: "Recently closed",
    href: "/ipos?status=closed",
    request: { status: "closed", sort: "closeDate", dir: "desc", pageSize: ROWS },
    empty: "No recently closed IPO.",
    columns: [
      ipoColumn,
      { key: "allot", header: "Allotment", render: (i) => formatDate(i.allotmentDate) ?? <MissingValue /> },
      {
        key: "listing",
        header: "Listing",
        align: "right",
        render: (i) => (i.listingDate ? <span>{formatDate(i.listingDate)} <span className="text-xs text-ink-600">(expected)</span></span> : <MissingValue />),
      },
    ],
  },
  {
    id: "activity-listed",
    title: "Recently listed",
    href: "/ipos?status=listed",
    request: { status: "listed", sort: "closeDate", dir: "desc", pageSize: ROWS },
    empty: "No listing confirmed in the official documents held.",
    columns: [
      ipoColumn,
      { key: "issue", header: "Issue price", render: (i) => (i.issuePricePaise === null ? <MissingValue /> : formatRupees(i.issuePricePaise)) },
      {
        key: "gain",
        header: "Listing gain",
        align: "right",
        render: (i) => (i.listing?.listingGainPercent == null ? <MissingValue /> : formatPercent(i.listing.listingGainPercent)),
      },
    ],
  },
];

function PanelCard({ panel, result }: { panel: Panel; result: ResearchResult<ResearchCatalogue> }) {
  return (
    <section aria-labelledby={panel.id} className="flex min-w-0 flex-col rounded-lg border border-paper-300 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-paper-200 px-5 py-4">
        <h3 id={panel.id} className="font-semibold text-ink-950">
          {panel.title}
        </h3>
        <Link
          href={panel.href}
          className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-sm text-sm font-semibold text-brand-700 hover:text-brand-800 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
        >
          View all<span className="sr-only"> {panel.title}</span> <span aria-hidden="true">→</span>
        </Link>
      </div>
      <div className="flex-1 px-5 py-2">
        {result.ok ? (
          <DataTable compact caption={`${panel.title}: list`} emptyMessage={panel.empty} rows={result.value.data} rowKey={(r) => r.id} columns={panel.columns} />
        ) : (
          <p role="status" className="py-8 text-center text-sm text-ink-600">
            {SHORT_STATE[result.failure === "not-found" ? "invalid-response" : result.failure]}
          </p>
        )}
      </div>
    </section>
  );
}

/** Home-page overview of IPO activity by lifecycle, from the research service only. */
export async function IpoActivity() {
  const client = researchClient();
  const results = await Promise.all(PANELS.map((p) => client.catalogue(p.request)));
  return (
    <section aria-labelledby="activity-heading" className="bg-paper-50">
      <div className="mx-auto grid max-w-page gap-8 px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-800">IPO activity</p>
          <h2 id="activity-heading" className="mt-3 font-display text-3xl font-semibold leading-tight text-ink-950">
            Open, upcoming, closed and listed
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {PANELS.map((panel, i) => (
            <PanelCard key={panel.id} panel={panel} result={results[i]!} />
          ))}
        </div>
      </div>
    </section>
  );
}
