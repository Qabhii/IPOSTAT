import Link from "next/link";
import {
  formatPaiseAsInr,
  SYNTHETIC_GMP,
  SYNTHETIC_IPOS,
  SYNTHETIC_PRICE_BANDS,
  SYNTHETIC_SUBSCRIPTIONS,
  selectLatestPriceBand,
  sortGmpHistoryChronologically,
  type Paise,
  type SubscriptionCategory,
} from "@ipo-stat/contracts";
import { MetricStat, TrendChart } from "@ipo-stat/ui";
import { formatCalendarDate, formatMultiple, formatPriceBandCompact, formatStatus } from "@/lib/format";
import { latestAvailableGmp } from "./snapshotData";

/** The synthetic IPO the hero preview and "View Research Demo" both show. */
export const DEMO_IPO_ID = "demo-mb-01";

const CATEGORY_LABEL: Record<SubscriptionCategory, string> = { qib: "QIB", nii: "NII", retail: "Retail" };
const CATEGORY_ORDER: SubscriptionCategory[] = ["qib", "nii", "retail"];

/** Static labels mirroring the product's sidebar; decorative, not navigation. */
const SIDEBAR = ["Overview", "IPO Explorer", "Research", "Screeners", "Watchlist", "Dashboard"];
/** Sections that exist on the full research page. */
const RESEARCH_SECTIONS = ["Overview", "Subscription", "GMP history", "Methodology"];

/**
 * A live, composed preview of the IPO research page for one synthetic IPO,
 * built from the same contracts and components as /ipos/[id] — not a
 * screenshot. Every value comes from the synthetic fixtures; anything the
 * fixtures don't have (e.g. a subscription category not yet observed) is
 * labelled as unavailable rather than filled in.
 */
export function ResearchPreview() {
  const ipo = SYNTHETIC_IPOS.find((candidate) => candidate.id === DEMO_IPO_ID);
  if (!ipo) return null;

  const band = selectLatestPriceBand(SYNTHETIC_PRICE_BANDS.filter((b) => b.ipoId === ipo.id));
  const gmpHistory = sortGmpHistoryChronologically(SYNTHETIC_GMP.filter((o) => o.ipoId === ipo.id));
  const latestGmp = latestAvailableGmp(gmpHistory);
  const subscriptions = SYNTHETIC_SUBSCRIPTIONS.filter((s) => s.ipoId === ipo.id);
  const availableMultiples = subscriptions.flatMap((s) =>
    s.subscription.status === "available" ? [s.subscription.value as number] : [],
  );
  const barScale = Math.max(...availableMultiples, 1);

  return (
    <figure
      aria-labelledby="research-preview-caption"
      className="overflow-hidden rounded-xl border border-ink-700 bg-ink-900 shadow-2xl shadow-ink-950/60"
    >
      <div className="flex">
        {/* Decorative product sidebar (static labels, not links). */}
        <div aria-hidden="true" className="hidden w-36 shrink-0 border-r border-ink-800 p-4 xl:block">
          <p className="mb-4 text-sm font-bold text-paper-50">IPO STAT</p>
          <ul className="space-y-1 text-xs text-ink-300">
            {SIDEBAR.map((item, i) => (
              <li
                key={item}
                className={`rounded-md px-2 py-1.5 ${i === 0 ? "bg-ink-800 font-medium text-brand-300" : ""}`}
              >
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="min-w-0 flex-1 space-y-4 p-4 sm:p-5">
          <p className="text-xs text-ink-300">
            IPO Explorer <span aria-hidden="true">›</span> {ipo.name}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-xl font-semibold text-paper-50">{ipo.name}</h2>
            <span className="rounded-full bg-ink-800 px-2 py-0.5 text-xs font-medium text-ink-100">
              {ipo.offeringType === "sme" ? "SME" : "Mainboard"}
            </span>
            <span className="rounded-full bg-brand-900 px-2 py-0.5 text-xs font-medium text-brand-200">
              {formatStatus(ipo.status)}
            </span>
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
              Synthetic demo
            </span>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-lg border border-ink-800 bg-ink-950/40 p-4 sm:flex sm:flex-wrap sm:justify-between">
            <MetricStat tone="dark" label="Price band" value={<span className="whitespace-nowrap">{formatPriceBandCompact(band)}</span>} />
            <MetricStat tone="dark" label="Lot size" value={<span className="whitespace-nowrap">{ipo.lotSize} shares</span>} />
            <MetricStat tone="dark" label="Opens" value={<span className="whitespace-nowrap">{formatCalendarDate(ipo.openDate)}</span>} />
            <MetricStat tone="dark" label="Closes" value={<span className="whitespace-nowrap">{formatCalendarDate(ipo.closeDate)}</span>} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <section aria-labelledby="preview-subscription" className="rounded-lg border border-ink-800 p-4">
              <h3 id="preview-subscription" className="mb-3 text-sm font-semibold text-paper-50">
                Subscription by category
              </h3>
              <ul className="space-y-2.5">
                {CATEGORY_ORDER.map((category) => {
                  const observation = subscriptions.find((s) => s.category === category)?.subscription;
                  const value = observation?.status === "available" ? (observation.value as number) : null;
                  return (
                    <li key={category} className="grid grid-cols-[3rem_1fr_auto] items-center gap-3 text-xs">
                      <span className="text-ink-200">{CATEGORY_LABEL[category]}</span>
                      <span aria-hidden="true" className="h-1.5 rounded-full bg-ink-800">
                        {value !== null ? (
                          <span
                            className="block h-full rounded-full bg-brand-400"
                            style={{ width: `${Math.min(100, (value / barScale) * 100)}%` }}
                          />
                        ) : null}
                      </span>
                      <span className="tabular text-right font-medium text-paper-50">
                        {value !== null ? formatMultiple(value) : "Not yet available"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section aria-labelledby="preview-gmp" className="rounded-lg border border-ink-800 p-4">
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                <h3 id="preview-gmp" className="text-sm font-semibold text-paper-50">
                  GMP history
                </h3>
                {latestGmp ? (
                  <p className="text-xs text-ink-300">
                    Latest available{" "}
                    <span className="tabular font-semibold text-brand-300">
                      {formatPaiseAsInr(latestGmp.value)}
                    </span>{" "}
                    · {formatCalendarDate(latestGmp.observedAt, { withYear: false })}
                  </p>
                ) : (
                  <p className="text-xs text-ink-300">No GMP observed yet</p>
                )}
              </div>
              <TrendChart
                tone="dark"
                width={240}
                height={160}
                title={`GMP history for ${ipo.name}`}
                description="Synthetic, indicative grey market premium observations. A dashed line marks an observation with no value; it is not a zero."
                points={gmpHistory.map((o) => ({
                  label: o.observedAt,
                  value: o.gmp.status === "available" ? (o.gmp.value as number) : null,
                }))}
                valueFormatter={(v) => formatPaiseAsInr(v as Paise)}
                labelFormatter={(label) => formatCalendarDate(label, { withYear: false })}
              />
            </section>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-800 pt-3">
            <ul aria-label="Sections on the full research page" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-300">
              {RESEARCH_SECTIONS.map((section, i) => (
                <li key={section} className={i === 0 ? "font-medium text-brand-300" : ""}>
                  {section}
                </li>
              ))}
            </ul>
            <Link
              href={`/ipos/${ipo.id}`}
              className="inline-flex min-h-10 items-center gap-1 rounded-sm text-xs font-semibold text-brand-300 hover:text-brand-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-400"
            >
              Open full research <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </div>
      <figcaption id="research-preview-caption" className="border-t border-ink-800 bg-ink-950/60 px-4 py-2 text-xs text-ink-300">
        Interface preview using synthetic demo data. Not a real IPO or market quote.
      </figcaption>
    </figure>
  );
}
