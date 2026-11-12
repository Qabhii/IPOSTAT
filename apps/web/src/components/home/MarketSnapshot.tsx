import Link from "next/link";
import type { Multiple } from "@ipo-stat/contracts";
import { DataTable } from "@ipo-stat/ui";
import { formatCalendarDate, formatInrCompact, formatMultiple, formatPriceBandCompact } from "@/lib/format";
import { CalendarIcon, PeopleIcon, TrendIcon } from "./icons";
import { highestLatestGmpRows, subscriptionRows, upcomingRows } from "./snapshotData";

const ROWS = 3;

const linkClass =
  "rounded-sm font-medium text-ink-900 underline-offset-2 hover:text-brand-800 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700";

function SnapshotCard({
  id,
  title,
  Icon,
  viewAllHref,
  children,
}: {
  id: string;
  title: string;
  Icon: (p: { className?: string }) => React.ReactElement;
  viewAllHref: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col rounded-lg border border-paper-300 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-paper-200 px-5 py-4">
        <h3 id={id} className="flex items-center gap-2 font-semibold text-ink-950">
          <Icon className="h-5 w-5 text-brand-700" />
          {title}
        </h3>
        <Link
          href={viewAllHref}
          className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-sm text-sm font-semibold text-brand-700 hover:text-brand-800 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
        >
          View all<span className="sr-only"> {title}</span> <span aria-hidden="true">→</span>
        </Link>
      </div>
      <div className="px-5 py-2">{children}</div>
    </section>
  );
}

function multipleCell(value: Multiple | null) {
  return value === null ? (
    <span className="text-ink-600">
      <span aria-hidden="true">—</span>
      <span className="sr-only">not yet available</span>
    </span>
  ) : (
    formatMultiple(value)
  );
}

/**
 * Market snapshot built only from the synthetic fixtures. It deliberately
 * has no "research signals" or positive/neutral views: labelled opinions on
 * individual IPOs would read as investment recommendations (A05 exclusions).
 */
export function MarketSnapshot() {
  const gmpRows = highestLatestGmpRows(ROWS);
  const upcoming = upcomingRows(ROWS);
  const subscriptions = subscriptionRows(ROWS);

  return (
    <section aria-labelledby="snapshot-heading" className="border-t border-paper-200 bg-paper-100">
      <div className="mx-auto grid max-w-page gap-10 px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-800">Market snapshot</p>
          <h2 id="snapshot-heading" className="mt-3 font-display text-3xl font-semibold leading-tight text-ink-950">
            IPO market at a glance
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-600">
            Selected IPOs from the synthetic prototype dataset. GMP is an indicative, unofficial
            figure, not a listing-price or return prediction.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <SnapshotCard id="snapshot-gmp" title="Highest latest GMP" Icon={TrendIcon} viewAllHref="/ipos">
            <DataTable
              compact
              caption="IPOs with the highest latest available GMP (synthetic)"
              emptyMessage="No GMP observations are available."
              rows={gmpRows}
              rowKey={(row) => row.ipo.id}
              columns={[
                {
                  key: "ipo",
                  header: "IPO",
                  render: (row) => (
                    <Link href={`/ipos/${row.ipo.id}`} className={linkClass}>
                      {row.ipo.name.replace(" (synthetic)", "")}
                    </Link>
                  ),
                },
                { key: "band", header: "Price band", render: (row) => formatPriceBandCompact(row.priceBand) },
                {
                  key: "gmp",
                  header: "Latest GMP",
                  align: "right",
                  render: (row) => (
                    <span className="font-semibold text-brand-800">{formatInrCompact(row.latestGmp.value)}</span>
                  ),
                },
              ]}
            />
          </SnapshotCard>

          <SnapshotCard id="snapshot-upcoming" title="Upcoming IPOs" Icon={CalendarIcon} viewAllHref="/ipos?status=draft">
            <DataTable
              compact
              caption="Upcoming IPOs, soonest first (synthetic)"
              emptyMessage="No upcoming IPOs."
              rows={upcoming}
              rowKey={(row) => row.ipo.id}
              columns={[
                {
                  key: "ipo",
                  header: "IPO",
                  render: (row) => (
                    <Link href={`/ipos/${row.ipo.id}`} className={linkClass}>
                      {row.ipo.name.replace(" (synthetic)", "")}
                    </Link>
                  ),
                },
                { key: "opens", header: "Opens", render: (row) => formatCalendarDate(row.ipo.openDate, { withYear: false }) },
                { key: "band", header: "Price band", align: "right", render: (row) => formatPriceBandCompact(row.priceBand) },
              ]}
            />
          </SnapshotCard>

          <SnapshotCard id="snapshot-subscription" title="Subscription snapshot" Icon={PeopleIcon} viewAllHref="/ipos">
            <DataTable
              compact
              caption="Subscription multiples by category for recent IPOs (synthetic)"
              emptyMessage="No subscription data is available."
              rows={subscriptions}
              rowKey={(row) => row.ipo.id}
              columns={[
                {
                  key: "ipo",
                  header: "IPO",
                  render: (row) => (
                    <Link href={`/ipos/${row.ipo.id}`} className={linkClass}>
                      {row.ipo.name.replace(" (synthetic)", "")}
                    </Link>
                  ),
                },
                { key: "retail", header: "Retail", align: "right", render: (row) => multipleCell(row.multiples.retail) },
                { key: "nii", header: "NII", align: "right", render: (row) => multipleCell(row.multiples.nii) },
                { key: "qib", header: "QIB", align: "right", render: (row) => multipleCell(row.multiples.qib) },
              ]}
            />
          </SnapshotCard>
        </div>
      </div>
    </section>
  );
}
