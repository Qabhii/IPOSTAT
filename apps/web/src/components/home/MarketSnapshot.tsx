import Link from "next/link";
import type { ResearchCatalogue, ResearchIpo } from "@ipo-stat/contracts";
import { DataTable } from "@ipo-stat/ui";
import {
  GMP_DISCLAIMER,
  GmpCell,
  MissingValue,
  ResearchUnavailableNotice,
  SourceAttribution,
} from "@/components/research/ResearchStates";
import { researchClient, type CatalogueRequest, type ResearchResult } from "@/lib/research/client";
import { formatDate, formatPercent, formatPriceBand, formatTimes } from "@/lib/research/format";
import { CalendarIcon, PeopleIcon, TrendIcon } from "./icons";

const ROWS = 5;

const linkClass =
  "inline-flex min-h-6 items-center rounded-sm font-medium text-ink-900 underline-offset-2 hover:text-brand-800 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700";

type Column = { key: string; header: string; align?: "right"; render: (ipo: ResearchIpo) => React.ReactNode };

interface CardSpec {
  id: string;
  title: string;
  Icon: (p: { className?: string }) => React.ReactElement;
  viewAllHref: string;
  request: CatalogueRequest;
  empty: string;
  extra: Column;
}

const nameColumn: Column = {
  key: "ipo",
  header: "IPO",
  render: (ipo) => (
    <span className="flex flex-col">
      <Link href={`/ipos/${ipo.id}`} className={linkClass}>
        {ipo.name}
      </Link>
      <span className="text-xs text-ink-600">
        {ipo.board === "sme" ? "SME" : "Mainboard"}
        {" · "}
        {formatPriceBand(ipo.priceBand) ?? "Price band not announced"}
      </span>
    </span>
  ),
};

const CARDS: CardSpec[] = [
  {
    id: "snapshot-open",
    title: "Open now",
    Icon: TrendIcon,
    viewAllHref: "/ipos?status=open",
    request: { status: "open", sort: "closeDate", dir: "asc", pageSize: ROWS },
    empty: "No IPO is open for bidding today.",
    extra: { key: "gmp", header: "GMP (unofficial)", align: "right", render: (ipo) => <GmpCell gmp={ipo.gmp} /> },
  },
  {
    id: "snapshot-upcoming",
    title: "Upcoming",
    Icon: CalendarIcon,
    viewAllHref: "/ipos?status=draft",
    request: { status: "upcoming", sort: "openDate", dir: "asc", pageSize: ROWS },
    empty: "No upcoming IPO has been announced.",
    extra: {
      key: "opens",
      header: "Opens",
      align: "right",
      render: (ipo) => formatDate(ipo.openDate) ?? <MissingValue label="Dates not announced" />,
    },
  },
  {
    id: "snapshot-closed",
    title: "Recently closed",
    Icon: PeopleIcon,
    viewAllHref: "/ipos?status=closed",
    request: { status: "closed", sort: "closeDate", dir: "desc", pageSize: ROWS },
    empty: "No recently closed IPO.",
    extra: {
      key: "subscribed",
      header: "Subscribed",
      align: "right",
      render: (ipo) =>
        ipo.subscriptionTotalTimes === null ? <MissingValue /> : formatTimes(ipo.subscriptionTotalTimes),
    },
  },
  {
    id: "snapshot-listed",
    title: "Recently listed",
    Icon: TrendIcon,
    viewAllHref: "/ipos?status=listed",
    request: { status: "listed", sort: "closeDate", dir: "desc", pageSize: ROWS },
    empty: "No recently listed IPO.",
    extra: {
      key: "gain",
      header: "Listing gain",
      align: "right",
      render: (ipo) =>
        ipo.listing?.listingGainPercent == null ? <MissingValue /> : formatPercent(ipo.listing.listingGainPercent),
    },
  },
];

function SnapshotCard({ spec, catalogue }: { spec: CardSpec; catalogue: ResearchCatalogue }) {
  const { Icon } = spec;
  return (
    <section aria-labelledby={spec.id} className="flex min-w-0 flex-col rounded-lg border border-paper-300 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-paper-200 px-5 py-4">
        <h3 id={spec.id} className="flex items-center gap-2 font-semibold text-ink-950">
          <Icon className="h-5 w-5 text-brand-700" />
          {spec.title}
        </h3>
        <Link
          href={spec.viewAllHref}
          className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-sm text-sm font-semibold text-brand-700 hover:text-brand-800 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
        >
          View all<span className="sr-only"> {spec.title}</span> <span aria-hidden="true">→</span>
        </Link>
      </div>
      <div className="px-5 py-2">
        <DataTable
          compact
          caption={`${spec.title} IPOs`}
          emptyMessage={spec.empty}
          rows={catalogue.data}
          rowKey={(ipo) => ipo.id}
          columns={[nameColumn, spec.extra]}
        />
      </div>
    </section>
  );
}

/**
 * Home-page market snapshot from the research service only. No rankings are
 * computed: each card is a provider-ordered list (by date). Without data,
 * one honest state replaces the cards; nothing is invented.
 */
export async function MarketSnapshot() {
  const client = researchClient();
  const results: Array<ResearchResult<ResearchCatalogue>> = await Promise.all(
    CARDS.map((card) => client.catalogue(card.request)),
  );
  const failure = results.find((r) => !r.ok);
  const loaded = results.flatMap((r) => (r.ok ? [r.value] : []));

  return (
    <section aria-labelledby="snapshot-heading" className="border-t border-paper-200 bg-paper-100">
      <div className="mx-auto grid max-w-page gap-8 px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-800">Market snapshot</p>
          <h2 id="snapshot-heading" className="mt-3 font-display text-3xl font-semibold leading-tight text-ink-950">
            IPO market at a glance
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-600">{GMP_DISCLAIMER}</p>
        </div>

        {failure && !failure.ok ? (
          <ResearchUnavailableNotice failure={failure.failure === "not-found" ? "invalid-response" : failure.failure} />
        ) : (
          <>
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {CARDS.map((spec, i) => (
                <SnapshotCard key={spec.id} spec={spec} catalogue={loaded[i]!} />
              ))}
            </div>
            {loaded[0] ? <SourceAttribution source={loaded[0].source} /> : null}
          </>
        )}
      </div>
    </section>
  );
}
