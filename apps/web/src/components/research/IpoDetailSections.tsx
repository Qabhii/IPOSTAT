import type { ResearchDateBasis, ResearchIpoDetail } from "@ipo-stat/contracts";
import { basisNote, formatCrore, formatDate, formatPercent, formatPriceBand, formatRupees, minimumOutlay } from "@/lib/research/format";
import { MissingValue } from "./ResearchStates";

function Fact({ label, value, missing = "Not published", note = null }: { label: string; value: string | null; missing?: string; note?: string | null }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold uppercase tracking-wider text-ink-600">{label}</dt>
      <dd className="mt-1 text-base font-medium text-ink-950">
        {value ?? <MissingValue label={missing} />}
        {value !== null && note ? <span className="block text-xs font-normal text-ink-600">{note}</span> : null}
      </dd>
    </div>
  );
}

export function IssueFacts({ ipo }: { ipo: ResearchIpoDetail }) {
  const outlay = minimumOutlay(ipo);
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
      <Fact label="Price band" value={formatPriceBand(ipo.priceBand)} missing="Not announced" />
      <Fact label="Issue price" value={ipo.issuePricePaise === null ? null : formatRupees(ipo.issuePricePaise)} missing="Not fixed yet" />
      <Fact label="Lot size" value={ipo.lotSize === null ? null : `${ipo.lotSize.toLocaleString("en-IN")} shares`} missing="Not announced" />
      <Fact
        label="Minimum investment"
        value={outlay === null ? null : formatRupees(outlay.paise)}
        note={outlay?.calculated ? `Calculated: minimum bid × ${ipo.issuePricePaise === null ? "top of price band" : "issue price"}` : null}
      />
      <Fact label="Issue size" value={ipo.issueSizeCrore === null ? null : formatCrore(ipo.issueSizeCrore)} />
      <Fact label="Face value" value={ipo.faceValuePaise === null ? null : formatRupees(ipo.faceValuePaise)} />
      <Fact label="Issue type" value={ipo.saleType} />
      <Fact label="Exchanges" value={ipo.exchanges} />
      <Fact label="Symbol / scrip code" value={[ipo.nseSymbol, ipo.bseScripCode].filter(Boolean).join(" · ") || null} />
      <Fact label="ISIN" value={ipo.isin} />
    </dl>
  );
}

export function IssueTimeline({ ipo }: { ipo: ResearchIpoDetail }) {
  const rows: Array<[string, string | null, ResearchDateBasis]> = [
    ["Opening", ipo.openDate, ipo.dateBasis.open],
    ["Closing", ipo.closeDate, ipo.dateBasis.close],
    ["Allotment", ipo.allotmentDate, ipo.dateBasis.allotment],
    ["Refunds", ipo.refundDate, "scheduled"],
    ["Credit to demat", ipo.creditToDematDate, "scheduled"],
    ["Listing", ipo.listingDate, ipo.dateBasis.listing],
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
      {rows.map(([label, date, basis]) => (
        <Fact key={label} label={label} value={formatDate(date)} missing="Not announced" note={basisNote(basis)} />
      ))}
    </dl>
  );
}

export function ListingResult({ ipo }: { ipo: ResearchIpoDetail }) {
  if (!ipo.listingConfirmed) {
    const expected = formatDate(ipo.listingDate);
    return (
      <p className="text-sm text-ink-600">
        {expected
          ? `Planned for ${expected}. No listing result is in the official documents held, so it is not shown as listed.`
          : "No listing date or result is in the official documents held."}
      </p>
    );
  }
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
      <Fact label="Listing price" value={ipo.listing?.listingPricePaise == null ? null : formatRupees(ipo.listing.listingPricePaise)} />
      <Fact label="Listing gain vs issue price" value={ipo.listing?.listingGainPercent == null ? null : formatPercent(ipo.listing.listingGainPercent)} />
      <Fact
        label="Latest close"
        value={ipo.lastClose === null ? null : formatRupees(ipo.lastClose.pricePaise)}
        note={ipo.lastClose === null ? null : `on ${formatDate(ipo.lastClose.tradingDate)}`}
      />
    </dl>
  );
}
