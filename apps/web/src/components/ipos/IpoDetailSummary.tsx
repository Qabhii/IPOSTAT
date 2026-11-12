import Link from "next/link";
import { MetricStat, SyntheticDataBadge } from "@ipo-stat/ui";
import { selectLatestPriceBand, type IpoSummary, type PriceBandRevision } from "@ipo-stat/contracts";
import { formatCalendarDate, formatPriceBand, formatStatus, formatTimestamp } from "@/lib/format";

/**
 * Navy header band for the research page: breadcrumb, editorial title,
 * category/status chips, the synthetic-data badge, and the key issue facts.
 */
export function IpoDetailSummary({
  ipo,
  priceBands,
}: {
  ipo: IpoSummary;
  priceBands: PriceBandRevision[];
}) {
  // By validated revisedAt timestamp, never by array position (M2-04).
  const latestBand = selectLatestPriceBand(priceBands);

  return (
    <header className="bg-ink-950 text-paper-50">
      <div className="mx-auto max-w-page px-4 pb-10 pt-8 sm:px-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="text-sm text-ink-300">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link
                href="/ipos"
                className="inline-flex min-h-6 items-center rounded-sm text-ink-200 underline-offset-4 hover:text-brand-300 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-400"
              >
                IPO Explorer
              </Link>
            </li>
            <li aria-hidden="true">›</li>
            <li aria-current="page" className="text-ink-300">
              {ipo.name}
            </li>
          </ol>
        </nav>

        <h1 className="mt-4 font-display text-3xl font-semibold leading-tight sm:text-4xl">{ipo.name}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-ink-800 px-2.5 py-0.5 text-xs font-medium text-ink-100">
            {ipo.offeringType === "sme" ? "SME" : "Mainboard"} IPO
          </span>
          <span className="rounded-full bg-brand-900 px-2.5 py-0.5 text-xs font-medium text-brand-200">
            {formatStatus(ipo.status)}
          </span>
          <SyntheticDataBadge />
        </div>

        <div className="mt-8 grid gap-6 rounded-lg border border-ink-800 bg-ink-900 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <MetricStat
            tone="dark"
            label="Price band"
            value={formatPriceBand(latestBand)}
            asOf={latestBand ? formatTimestamp(latestBand.revisedAt) : undefined}
          />
          <MetricStat tone="dark" label="Lot size" value={`${ipo.lotSize} shares`} />
          <MetricStat tone="dark" label="Open date" value={formatCalendarDate(ipo.openDate)} />
          <MetricStat tone="dark" label="Close date" value={formatCalendarDate(ipo.closeDate)} />
        </div>
      </div>
    </header>
  );
}
