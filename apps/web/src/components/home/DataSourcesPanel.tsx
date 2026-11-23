/**
 * Hero companion panel: a truthful description of what IPO STAT shows and
 * where it comes from. It contains no IPO names, prices or market figures.
 */
const ROWS: Array<{ what: string; how: string }> = [
  { what: "IPO calendar, dates, price bands, lot sizes", how: "From an authorized data provider once connected, attributed on every page" },
  { what: "Grey market premium and its history", how: "Unofficial, always labelled and time-stamped" },
  { what: "Subscription by investor category", how: "Exchange figures as published; blanks stay blank" },
  { what: "Missing or unavailable data", how: "Shown as missing, never as zero or an estimate" },
];

export function DataSourcesPanel() {
  return (
    <section
      aria-labelledby="data-sources-heading"
      className="rounded-xl border border-ink-700 bg-ink-900/80 p-6 shadow-xl backdrop-blur-sm sm:p-8"
    >
      <h2 id="data-sources-heading" className="font-display text-xl font-semibold text-paper-50">
        What you see, and where it comes from
      </h2>
      <dl className="mt-6 divide-y divide-ink-700">
        {ROWS.map(({ what, how }) => (
          <div key={what} className="grid gap-1 py-4 first:pt-0 last:pb-0 sm:grid-cols-2 sm:gap-6">
            <dt className="font-medium text-paper-50">{what}</dt>
            <dd className="text-sm leading-relaxed text-ink-300">{how}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
