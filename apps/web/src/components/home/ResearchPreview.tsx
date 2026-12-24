import Link from "next/link";
import { MetricStat } from "@ipo-stat/ui";
import { SubscriptionBars } from "@/components/research/SubscriptionBars";
import { DOCUMENT_LABELS, formatDate, formatInstantIst, formatPriceBand, STATUS_LABELS } from "@/lib/research/format";
import type { PreviewState } from "@/lib/research/preview";

/** Static labels mirroring the product's sidebar; decorative, not navigation. */
const SIDEBAR = ["Overview", "IPO Explorer", "Research", "Screeners", "Watchlist", "Dashboard"];
/** Sections that exist on the full research page. */
const RESEARCH_SECTIONS = ["Overview", "Dates", "Documents", "Source"];

const EMPTY_MESSAGE: Record<Exclude<PreviewState["kind"], "ok">, string> = {
  empty: "No current IPO to preview right now.",
  failure: "A live IPO from IPO STAT's research data appears here once the data source is connected.",
};

function Shell({ children, caption }: { children: React.ReactNode; caption: string }) {
  return (
    <figure
      aria-labelledby="research-preview-caption"
      className="overflow-hidden rounded-xl border border-ink-700 bg-ink-900 shadow-2xl shadow-ink-950/60"
    >
      <div className="flex">
        <div aria-hidden="true" className="hidden w-36 shrink-0 border-r border-ink-800 p-4 xl:block">
          <p className="mb-4 text-sm font-bold text-paper-50">IPO STAT</p>
          <ul className="space-y-1 text-xs text-ink-300">
            {SIDEBAR.map((item, i) => (
              <li key={item} className={`rounded-md px-2 py-1.5 ${i === 0 ? "bg-ink-800 font-medium text-brand-300" : ""}`}>
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="min-w-0 flex-1 space-y-4 p-4 sm:p-5">{children}</div>
      </div>
      <figcaption id="research-preview-caption" className="border-t border-ink-800 bg-ink-950/60 px-4 py-2 text-xs text-ink-300">
        {caption}
      </figcaption>
    </figure>
  );
}

/**
 * The hero's research preview: the original composed research-page preview,
 * now filled from one real IPO record (see loadPreview). Without data it
 * keeps its frame and shows a one-line state in place of the record; it
 * never shows invented values.
 */
export function ResearchPreview({ preview }: { preview: PreviewState }) {
  if (preview.kind !== "ok") {
    return (
      <Shell caption="IPO research preview">
        <p className="text-xs text-ink-300">
          IPO Explorer <span aria-hidden="true">›</span> Research
        </p>
        <div className="grid min-h-[16rem] place-items-center rounded-lg border border-dashed border-ink-700 p-6 text-center">
          <p role="status" className="max-w-xs text-sm text-ink-200">
            {EMPTY_MESSAGE[preview.kind]}
          </p>
        </div>
        <ul aria-label="Sections on the full research page" className="flex flex-wrap gap-x-4 gap-y-1 border-t border-ink-800 pt-3 text-xs text-ink-300">
          {RESEARCH_SECTIONS.map((section) => (
            <li key={section}>{section}</li>
          ))}
        </ul>
      </Shell>
    );
  }

  const { data: ipo, source } = preview.detail;
  const updated = formatInstantIst(source.fetchedAt);
  return (
    <Shell caption={`Source: ${source.providerName}${updated ? ` · checked ${updated}` : ""}`}>
      <p className="text-xs text-ink-300">
        IPO Explorer <span aria-hidden="true">›</span> {ipo.name}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-display text-xl font-semibold text-paper-50">{ipo.name}</h2>
        <span className="rounded-full bg-ink-800 px-2 py-0.5 text-xs font-medium text-ink-100">
          {ipo.board === "sme" ? "SME" : "Mainboard"}
        </span>
        <span className="rounded-full bg-brand-900 px-2 py-0.5 text-xs font-medium text-brand-200">{STATUS_LABELS[ipo.status]}</span>
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7.5rem),1fr))] gap-x-6 gap-y-4 rounded-lg border border-ink-800 bg-ink-950/40 p-4 sm:flex sm:flex-wrap sm:justify-between">
        <MetricStat tone="dark" label="Price band" value={<span className="whitespace-nowrap">{formatPriceBand(ipo.priceBand) ?? "Not available"}</span>} />
        <MetricStat tone="dark" label="Lot size" value={<span className="whitespace-nowrap">{ipo.lotSize === null ? "Not available" : `${ipo.lotSize} shares`}</span>} />
        <MetricStat tone="dark" label="Opens" value={<span className="whitespace-nowrap">{formatDate(ipo.openDate) ?? "Not available"}</span>} />
        <MetricStat tone="dark" label="Closes" value={<span className="whitespace-nowrap">{formatDate(ipo.closeDate) ?? "Not available"}</span>} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <section aria-labelledby="preview-subscription" className="rounded-lg border border-ink-800 p-4">
          <h3 id="preview-subscription" className="mb-3 text-sm font-semibold text-paper-50">
            Subscription by category
          </h3>
          {ipo.subscription.status === "available" && ipo.subscription.value.categories.length > 0 ? (
            <SubscriptionBars subscription={ipo.subscription.value} tone="dark" />
          ) : (
            <p className="text-xs text-ink-300">Not in the official documents held.</p>
          )}
        </section>
        <section aria-labelledby="preview-documents" className="rounded-lg border border-ink-800 p-4">
          <h3 id="preview-documents" className="mb-3 text-sm font-semibold text-paper-50">
            Official documents
          </h3>
          {ipo.documents.length > 0 ? (
            <ul className="space-y-2 text-xs text-ink-200">
              {ipo.documents.slice(0, 4).map((d) => (
                <li key={d.url} className="flex justify-between gap-3">
                  <span>{DOCUMENT_LABELS[d.type]}</span>
                  <span className="whitespace-nowrap text-ink-300">{formatDate(d.filedOn) ?? "Date not published"}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-ink-300">None collected yet.</p>
          )}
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
    </Shell>
  );
}
