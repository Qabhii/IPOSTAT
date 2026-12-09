import Link from "next/link";
import type { ResearchIpo } from "@ipo-stat/contracts";
import { DataTable } from "@ipo-stat/ui";
import { GMP_DISCLAIMER, MissingValue, SourceAttribution } from "@/components/research/ResearchStates";
import { researchClient, type ResearchFailure } from "@/lib/research/client";
import { formatDate, formatGmpAmount, formatPercent, formatPriceBand, formatTimes, STATUS_LABELS } from "@/lib/research/format";
import { CalendarIcon, PeopleIcon, TrendIcon } from "./icons";

const ROWS = 3;

const linkClass =
  "inline-flex min-h-6 items-center rounded-sm font-medium text-ink-900 underline-offset-2 hover:text-brand-800 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700";

/** Short, in-card states: the card keeps its place in the layout. */
const CARD_STATE: Record<Exclude<ResearchFailure, "not-found">, string> = {
  "not-connected": "Live data not connected yet.",
  "provider-not-configured": "Live data not connected yet.",
  unavailable: "Live data temporarily unavailable.",
  "invalid-response": "Data could not be verified, so none is shown.",
};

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
      <div className="flex-1 px-5 py-2">{children}</div>
    </section>
  );
}

function CardState({ message }: { message: string }) {
  return (
    <p role="status" className="py-8 text-center text-sm text-ink-600">
      {message}
    </p>
  );
}

const nameCell = (ipo: ResearchIpo) => (
  <Link href={`/ipos/${ipo.id}`} className={linkClass}>
    {ipo.name}
  </Link>
);

function uniqueById(rows: ResearchIpo[]): ResearchIpo[] {
  const seen = new Set<string>();
  return rows.filter((r) => !seen.has(r.id) && seen.add(r.id));
}

/** Highest latest GMP among open and upcoming IPOs that have a comparable (percentage) reading. */
export function rankLatestGmp(rows: ResearchIpo[], limit: number): ResearchIpo[] {
  return uniqueById(rows)
    .filter((r) => r.gmp !== null && r.gmp.percentage !== null)
    .sort((a, b) => Number(b.gmp!.percentage) - Number(a.gmp!.percentage) || a.name.localeCompare(b.name))
    .slice(0, limit);
}

/**
 * Home-page market snapshot (original three-card composition), filled only
 * from the research service. Each card keeps its place and shows a short
 * state when data is missing; nothing is invented.
 */
export async function MarketSnapshot() {
  const client = researchClient();
  const [summary, open, upcoming, closed] = await Promise.all([
    client.summary(),
    client.catalogue({ status: "open", sort: "closeDate", dir: "asc", pageSize: 50 }),
    client.catalogue({ status: "upcoming", sort: "openDate", dir: "asc", pageSize: 50 }),
    client.catalogue({ status: "closed", sort: "closeDate", dir: "desc", pageSize: ROWS }),
  ]);
  const failureOf = (r: typeof open) => (r.ok ? null : CARD_STATE[r.failure === "not-found" ? "invalid-response" : r.failure]);

  const gmpFailure = failureOf(open) ?? failureOf(upcoming);
  const gmpRows = open.ok && upcoming.ok ? rankLatestGmp([...open.value.data, ...upcoming.value.data], ROWS) : [];
  const upcomingRows = upcoming.ok ? upcoming.value.data.slice(0, ROWS) : [];
  const subscriptionRows = uniqueById([...(open.ok ? open.value.data : []), ...(closed.ok ? closed.value.data : [])])
    .filter((r) => r.subscriptionTotalTimes !== null)
    .slice(0, ROWS);
  const subscriptionFailure = failureOf(open) ?? failureOf(closed);
  const source = [open, upcoming, closed].find((r) => r.ok);

  return (
    <section aria-labelledby="snapshot-heading" className="border-t border-paper-200 bg-paper-100">
      <div className="mx-auto grid max-w-page gap-10 px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-800">Market snapshot</p>
          <h2 id="snapshot-heading" className="mt-3 font-display text-3xl font-semibold leading-tight text-ink-950">
            IPO market at a glance
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-600">{GMP_DISCLAIMER}</p>
        </div>

        {summary.ok ? (
          <div>
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {(["upcoming", "open", "closed", "listed"] as const).map((status) => (
                <div key={status} className="rounded-lg border border-paper-300 bg-white px-5 py-4 shadow-sm">
                  <dt className="text-xs font-semibold uppercase tracking-wider text-ink-600">{STATUS_LABELS[status]}</dt>
                  <dd className="mt-1 font-display text-3xl font-semibold text-ink-950">{summary.value.data.byStatus[status]}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-xs text-ink-600">
              Counts cover {summary.value.data.coverage.charAt(0).toLowerCase() + summary.value.data.coverage.slice(1)}; they are not
              market-wide totals. Mainboard {summary.value.data.byBoard.mainboard} · SME {summary.value.data.byBoard.sme}.
            </p>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <SnapshotCard id="snapshot-gmp" title="Highest latest GMP" Icon={TrendIcon} viewAllHref="/ipos?status=open">
            {gmpFailure ? (
              <CardState message={gmpFailure} />
            ) : (
              <DataTable
                compact
                caption="Open and upcoming IPOs with the highest latest GMP, as a percentage of the cap price"
                emptyMessage="No GMP reported for current IPOs."
                rows={gmpRows}
                rowKey={(r) => r.id}
                columns={[
                  { key: "ipo", header: "IPO", render: nameCell },
                  { key: "band", header: "Price band", render: (r) => formatPriceBand(r.priceBand) ?? <MissingValue label="Not announced" /> },
                  {
                    key: "gmp",
                    header: "Latest GMP",
                    align: "right",
                    render: (r) => (
                      <span className="whitespace-nowrap font-semibold text-brand-800">
                        {formatGmpAmount(r.gmp!)} <span className="font-normal text-ink-600">({formatPercent(r.gmp!.percentage!)})</span>
                      </span>
                    ),
                  },
                ]}
              />
            )}
          </SnapshotCard>

          <SnapshotCard id="snapshot-upcoming" title="Upcoming IPOs" Icon={CalendarIcon} viewAllHref="/ipos?status=draft">
            {failureOf(upcoming) ? (
              <CardState message={failureOf(upcoming)!} />
            ) : (
              <DataTable
                compact
                caption="Upcoming IPOs, soonest first"
                emptyMessage="No upcoming IPO announced."
                rows={upcomingRows}
                rowKey={(r) => r.id}
                columns={[
                  { key: "ipo", header: "IPO", render: nameCell },
                  { key: "opens", header: "Opens", render: (r) => (r.openDate ? formatDate(r.openDate) : <MissingValue label="Not announced" />) },
                  { key: "band", header: "Price band", align: "right", render: (r) => formatPriceBand(r.priceBand) ?? <MissingValue label="Not announced" /> },
                ]}
              />
            )}
          </SnapshotCard>

          <SnapshotCard id="snapshot-subscription" title="Subscription snapshot" Icon={PeopleIcon} viewAllHref="/ipos?status=closed">
            {subscriptionFailure ? (
              <CardState message={subscriptionFailure} />
            ) : (
              <DataTable
                compact
                caption="Overall subscription for current and recently closed IPOs"
                emptyMessage="No subscription figures published yet."
                rows={subscriptionRows}
                rowKey={(r) => r.id}
                columns={[
                  { key: "ipo", header: "IPO", render: nameCell },
                  { key: "status", header: "Status", render: (r) => STATUS_LABELS[r.status] },
                  { key: "total", header: "Subscribed", align: "right", render: (r) => formatTimes(r.subscriptionTotalTimes!) },
                ]}
              />
            )}
          </SnapshotCard>
        </div>

        {source && source.ok ? <SourceAttribution source={source.value.source} /> : null}
      </div>
    </section>
  );
}
