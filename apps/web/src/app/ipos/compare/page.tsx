import type { Metadata } from "next";
import Link from "next/link";
import { RESEARCH_IPO_ID, type RawExplorerParams, type ResearchIpoDetail, type ResearchSource } from "@ipo-stat/contracts";
import { ExplorerHeader } from "@/components/ipos/ExplorerHeader";
import { PageContainer } from "@/components/PageContainer";
import { GMP_DISCLAIMER, MissingValue, SHORT_STATE, SourceAttribution } from "@/components/research/ResearchStates";
import { researchClient } from "@/lib/research/client";
import {
  formatCrore,
  formatDate,
  formatGmpAmount,
  formatInstantIst,
  formatPercent,
  formatPriceBand,
  formatRupees,
  formatTimes,
  STATUS_LABELS,
} from "@/lib/research/format";

export const metadata: Metadata = {
  title: "Compare IPOs",
  description: "Compare two or three Indian IPOs side by side: issue terms, unofficial GMP and its movement, subscription and listing outcome.",
};

const SLOTS = ["a", "b", "c"] as const;

function selectedIds(raw: RawExplorerParams): string[] {
  const ids: string[] = [];
  for (const slot of SLOTS) {
    const v = raw[slot];
    const id = Array.isArray(v) ? v[0] : v;
    if (id && RESEARCH_IPO_ID.test(id) && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

/** First and last day-wise readings with a value, for a labelled change (never mixed with the current reading). */
function gmpMovement(ipo: ResearchIpoDetail): { from: string; to: string; fromPaise: number; toPaise: number } | null {
  if (ipo.gmpHistory.status !== "available") return null;
  const points = ipo.gmpHistory.value.filter((p) => p.premiumPaise !== null);
  if (points.length < 2) return null;
  const first = points[0]!;
  const last = points[points.length - 1]!;
  return { from: first.date, to: last.date, fromPaise: first.premiumPaise!, toPaise: last.premiumPaise! };
}

type Row = { label: string; render: (ipo: ResearchIpoDetail) => React.ReactNode };

const ROWS: Row[] = [
  { label: "Category", render: (i) => (i.board === "sme" ? "SME" : "Mainboard") },
  { label: "Status", render: (i) => STATUS_LABELS[i.status] },
  { label: "Open – close", render: (i) => (i.openDate && i.closeDate ? `${formatDate(i.openDate)} – ${formatDate(i.closeDate)}` : <MissingValue label="Not announced" />) },
  { label: "Price band", render: (i) => formatPriceBand(i.priceBand) ?? <MissingValue label="Not announced" /> },
  { label: "Issue price", render: (i) => (i.issuePricePaise === null ? <MissingValue label="Not fixed yet" /> : formatRupees(i.issuePricePaise)) },
  { label: "Lot size", render: (i) => (i.lotSize === null ? <MissingValue label="Not announced" /> : `${i.lotSize.toLocaleString("en-IN")} shares`) },
  { label: "Minimum investment", render: (i) => (i.minInvestmentPaise === null ? <MissingValue /> : formatRupees(i.minInvestmentPaise)) },
  { label: "Issue size", render: (i) => (i.issueSizeCrore === null ? <MissingValue /> : formatCrore(i.issueSizeCrore)) },
  {
    label: "Latest GMP (unofficial)",
    render: (i) =>
      i.gmp ? (
        <span>
          {formatGmpAmount(i.gmp)}
          {i.gmp.percentage !== null ? ` (${formatPercent(i.gmp.percentage)} of cap price)` : ""}
          <span className="block text-xs text-ink-600">{i.gmp.observedAt ? `reported ${formatInstantIst(i.gmp.observedAt)}` : "report time not published"}</span>
        </span>
      ) : (
        <MissingValue label="No GMP reported" />
      ),
  },
  {
    label: "GMP movement (day-wise history)",
    render: (i) => {
      const m = gmpMovement(i);
      if (!m) return <MissingValue label={i.gmpHistory.status === "not-in-plan" ? "History not in data plan" : "Not enough history"} />;
      const change = m.toPaise - m.fromPaise;
      return (
        <span>
          {formatRupees(m.fromPaise)} → {formatRupees(m.toPaise)} ({change > 0 ? "+" : ""}
          {formatRupees(change)})
          <span className="block text-xs text-ink-600">
            {formatDate(m.from)} to {formatDate(m.to)}
          </span>
        </span>
      );
    },
  },
  {
    label: "Subscription by category",
    render: (i) =>
      i.subscription.status === "available" && i.subscription.value.categories.length > 0 ? (
        <ul className="space-y-0.5">
          {i.subscription.value.categories.map((c) => (
            <li key={c.key}>
              {c.key === "TOTAL" ? "Total" : c.key.replace(/_/g, " ")}: {c.times === null ? <MissingValue /> : formatTimes(c.times)}
            </li>
          ))}
        </ul>
      ) : (
        <MissingValue label={i.subscription.status === "not-in-plan" ? "Not in data plan" : "Not published"} />
      ),
  },
  {
    label: "Listing outcome",
    render: (i) =>
      i.listing && i.listingConfirmed ? (
        <span>
          {i.listing.listingPricePaise === null ? "" : `${formatRupees(i.listing.listingPricePaise)} `}
          {i.listing.listingGainPercent === null ? "" : `(${formatPercent(i.listing.listingGainPercent)})`}
        </span>
      ) : (
        <MissingValue label="Not listed yet" />
      ),
  },
];

const selectClass =
  "min-h-10 w-full rounded-md border border-ink-400 bg-white px-3 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700";

export default async function ComparePage({ searchParams }: { searchParams: Promise<RawExplorerParams> }) {
  const ids = selectedIds(await searchParams);
  const client = researchClient();
  const options = await client.catalogue({ sort: "openDate", dir: "desc", pageSize: 50 });
  const details = await Promise.all(ids.map((id) => client.detail(id)));
  const loaded = details.flatMap((d) => (d.ok ? [d.value] : []));
  const failure = details.find((d) => !d.ok && d.failure !== "not-found");
  const source: ResearchSource | null = loaded[0]?.source ?? (options.ok ? options.value.source : null);

  return (
    <>
      <ExplorerHeader
        active="/ipos/compare"
        title="Compare IPOs"
        intro="Choose two or three IPOs to compare issue terms, unofficial GMP and its movement, subscription and listing outcome side by side."
      />
      <PageContainer>
        <div className="space-y-6">
          <section aria-labelledby="compare-choose-heading" className="rounded-lg border border-paper-300 bg-white p-5 shadow-sm sm:p-6">
            <h2 id="compare-choose-heading" className="mb-4 font-display text-2xl font-semibold text-ink-950">
              Choose IPOs
            </h2>
            {options.ok ? (
              <form method="get" action="/ipos/compare" className="grid gap-4 sm:grid-cols-[repeat(3,minmax(0,1fr))_auto] sm:items-end">
                {SLOTS.map((slot, index) => (
                  <label key={slot} className="space-y-1 text-sm font-medium text-ink-900">
                    <span>IPO {index + 1}{index === 2 ? " (optional)" : ""}</span>
                    <select name={slot} defaultValue={ids[index] ?? ""} className={selectClass}>
                      <option value="">Select an IPO</option>
                      {options.value.data.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name} ({o.board === "sme" ? "SME" : "Mainboard"}, {STATUS_LABELS[o.status]})
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                <button
                  type="submit"
                  className="min-h-10 rounded-md bg-ink-950 px-5 text-sm font-semibold text-paper-50 hover:bg-ink-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
                >
                  Compare
                </button>
              </form>
            ) : (
              <p role="status" className="text-sm text-ink-600">
                {SHORT_STATE[options.failure === "not-found" ? "invalid-response" : options.failure]}
              </p>
            )}
          </section>

          <section aria-labelledby="compare-results-heading" className="rounded-lg border border-paper-300 bg-white p-5 shadow-sm sm:p-6">
            <h2 id="compare-results-heading" className="mb-4 font-display text-2xl font-semibold text-ink-950">
              Side by side
            </h2>
            {failure && !failure.ok ? (
              <p role="status" className="text-sm text-ink-600">
                {SHORT_STATE[failure.failure === "not-found" ? "invalid-response" : failure.failure]}
              </p>
            ) : loaded.length < 2 ? (
              <p role="status" className="text-sm text-ink-600">
                Select at least two IPOs to compare.
              </p>
            ) : (
              <div className="relative overflow-x-auto" role="region" aria-label="IPO comparison" tabIndex={0}>
                <table className="w-full min-w-[40rem] text-left text-sm">
                  <caption className="sr-only">Comparison of the selected IPOs</caption>
                  <thead>
                    <tr className="border-b border-paper-300">
                      <th scope="col" className="w-48 py-3 pr-4 text-xs font-semibold uppercase tracking-wider text-ink-600">
                        Metric
                      </th>
                      {loaded.map((d) => (
                        <th key={d.data.id} scope="col" className="py-3 pr-4 align-bottom">
                          <Link href={`/ipos/${d.data.id}`} className="inline-flex min-h-6 items-center font-semibold text-brand-800 underline-offset-2 hover:underline">
                            {d.data.name}
                          </Link>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-paper-200">
                    {ROWS.map((row) => (
                      <tr key={row.label}>
                        <th scope="row" className="py-3 pr-4 align-top text-xs font-semibold uppercase tracking-wider text-ink-600">
                          {row.label}
                        </th>
                        {loaded.map((d) => (
                          <td key={d.data.id} className="py-3 pr-4 align-top text-ink-900">
                            {row.render(d.data)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="mt-5 space-y-3 border-t border-paper-200 pt-5 text-xs leading-relaxed text-ink-600">
              <p>
                Each GMP figure shows its own reading time; readings taken at different times are not directly comparable.
                GMP percentages are relative to each IPO&rsquo;s own cap price. Missing values stay missing.
              </p>
              <p>{GMP_DISCLAIMER}</p>
              {source ? <SourceAttribution source={source} /> : null}
            </div>
          </section>
        </div>
      </PageContainer>
    </>
  );
}
