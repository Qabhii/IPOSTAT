import type { ResearchGmpPoint, ResearchIpoDetail, ResearchSection, ResearchSubscription } from "@ipo-stat/contracts";
import { formatSignedPaise } from "@ipo-stat/contracts";
import { DataTable, TrendChart } from "@ipo-stat/ui";
import { formatCalendarDate } from "@/lib/format";
import {
  formatCrore,
  formatDate,
  formatGmpAmount,
  formatInstantIst,
  formatPercent,
  formatPriceBand,
  formatRupees,
  formatTimes,
} from "@/lib/research/format";
import { GMP_DISCLAIMER, MissingValue } from "./ResearchStates";

function Fact({ label, value, missing = "Not published" }: { label: string; value: string | null; missing?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold uppercase tracking-wider text-ink-600">{label}</dt>
      <dd className="mt-1 text-base font-medium text-ink-950">{value ?? <MissingValue label={missing} />}</dd>
    </div>
  );
}

export function IssueFacts({ ipo }: { ipo: ResearchIpoDetail }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
      <Fact label="Price band" value={formatPriceBand(ipo.priceBand)} missing="Not announced" />
      <Fact label="Issue price" value={ipo.issuePricePaise === null ? null : formatRupees(ipo.issuePricePaise)} missing="Not fixed yet" />
      <Fact label="Lot size" value={ipo.lotSize === null ? null : `${ipo.lotSize.toLocaleString("en-IN")} shares`} missing="Not announced" />
      <Fact label="Minimum investment" value={ipo.minInvestmentPaise === null ? null : formatRupees(ipo.minInvestmentPaise)} />
      <Fact label="Issue size" value={ipo.issueSizeCrore === null ? null : formatCrore(ipo.issueSizeCrore)} />
      <Fact label="Face value" value={ipo.faceValuePaise === null ? null : formatRupees(ipo.faceValuePaise)} />
      <Fact label="Issue type" value={ipo.saleType} />
      <Fact label="Exchanges" value={ipo.exchanges} />
      <Fact label="Symbol / scrip code" value={[ipo.nseSymbol, ipo.bseScripCode].filter(Boolean).join(" · ") || null} />
    </dl>
  );
}

export function IssueTimeline({ ipo }: { ipo: ResearchIpoDetail }) {
  const rows: Array<[string, string | null]> = [
    ["Opens", ipo.openDate],
    ["Closes", ipo.closeDate],
    ["Allotment", ipo.allotmentDate],
    ["Refunds", ipo.refundDate],
    ["Credit to demat", ipo.creditToDematDate],
    [ipo.listingConfirmed ? "Listed on" : "Listing (expected)", ipo.listingDate],
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
      {rows.map(([label, date]) => (
        <Fact key={label} label={label} value={formatDate(date)} missing="Not announced" />
      ))}
    </dl>
  );
}

export function ListingResult({ ipo }: { ipo: ResearchIpoDetail }) {
  if (!ipo.listing || !ipo.listingConfirmed) {
    const expected = formatDate(ipo.listingDate);
    return (
      <p className="text-sm text-ink-600">
        {expected ? `Listing not confirmed yet; expected ${expected}.` : "Not listed yet."}
      </p>
    );
  }
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
      <Fact label="Listing price" value={ipo.listing.listingPricePaise === null ? null : formatRupees(ipo.listing.listingPricePaise)} />
      <Fact label="Listing gain vs issue price" value={ipo.listing.listingGainPercent === null ? null : formatPercent(ipo.listing.listingGainPercent)} />
    </dl>
  );
}

function SectionGap({ section, what }: { section: ResearchSection<unknown>; what: string }) {
  if (section.status === "not-in-plan") {
    return (
      <p role="status" className="text-sm text-ink-600">
        {what} is not included in IPO STAT&rsquo;s current data plan, so none is shown.
      </p>
    );
  }
  return (
    <p role="status" className="text-sm text-ink-600">
      {what} is unavailable from the provider right now. Nothing is shown in its place.
    </p>
  );
}

export function CurrentGmp({ ipo }: { ipo: ResearchIpoDetail }) {
  if (!ipo.gmp) return <p className="text-sm text-ink-600">No grey market premium has been reported for this IPO.</p>;
  const observed = ipo.gmp.observedAt ? formatInstantIst(ipo.gmp.observedAt) : null;
  return (
    <div>
      <p className="font-display text-3xl font-semibold text-ink-950">
        {formatGmpAmount(ipo.gmp)}
        {ipo.gmp.percentage !== null ? (
          <span className="ml-2 text-lg font-medium text-ink-600">({formatPercent(ipo.gmp.percentage)})</span>
        ) : null}
      </p>
      <p className="mt-1 text-xs text-ink-600">
        Unofficial · {observed ? `reported ${observed}` : "report time not published"}
      </p>
    </div>
  );
}

export function GmpHistory({ name, history }: { name: string; history: ResearchSection<ResearchGmpPoint[]> }) {
  if (history.status !== "available") return <SectionGap section={history} what="GMP history" />;
  if (history.value.length === 0) return <p className="text-sm text-ink-600">The provider has no GMP history for this IPO.</p>;
  return (
    <div className="space-y-4">
      {history.value.length > 1 ? (
        <TrendChart
          title={`GMP history for ${name}`}
          description="Daily last reported grey market premium in rupees. Days without a reading are shown as gaps."
          points={history.value.map((p) => ({ label: p.date, value: p.premiumPaise }))}
          valueFormatter={(v) => formatSignedPaise(v)}
          labelFormatter={(d) => formatCalendarDate(d, { withYear: false })}
        />
      ) : null}
      <DataTable
        caption="Daily GMP readings"
        emptyMessage="No readings."
        rows={history.value}
        rowKey={(p) => p.date}
        columns={[
          { key: "date", header: "Date", render: (p) => formatCalendarDate(p.date) },
          {
            key: "gmp",
            header: "GMP",
            render: (p) =>
              p.premiumPaise === null ? (
                <MissingValue label="No reading that day" />
              ) : (
                formatGmpAmount({ premiumPaise: p.premiumPaise, percentage: null, observedAt: null })
              ),
          },
          { key: "pct", header: "% of cap price", render: (p) => (p.percentage === null ? <MissingValue /> : formatPercent(p.percentage)) },
        ]}
      />
    </div>
  );
}

export function SubscriptionTable({ subscription }: { subscription: ResearchSection<ResearchSubscription> }) {
  if (subscription.status !== "available") return <SectionGap section={subscription} what="Subscription data" />;
  const { categories, observedAt } = subscription.value;
  if (categories.length === 0) return <p className="text-sm text-ink-600">Bidding figures have not been published yet.</p>;
  const observed = observedAt ? formatInstantIst(observedAt) : null;
  return (
    <div className="space-y-3">
      <DataTable
        caption="Subscription by investor category (times subscribed)"
        emptyMessage="No categories published."
        rows={categories}
        rowKey={(c) => c.key}
        columns={[
          { key: "label", header: "Category", render: (c) => c.label },
          { key: "times", header: "Subscribed", render: (c) => (c.times === null ? <MissingValue label="Blank in exchange data" /> : formatTimes(c.times)) },
        ]}
      />
      <p className="text-xs text-ink-600">{observed ? `Exchange figures as of ${observed}.` : "Observation time not published."}</p>
    </div>
  );
}

export { GMP_DISCLAIMER };
