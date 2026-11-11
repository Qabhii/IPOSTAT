import { Card, MetricStat, SyntheticDataBadge } from "@ipo-stat/ui";
import {
  formatPaiseAsInr,
  selectLatestPriceBand,
  type IpoSummary,
  type PriceBandRevision,
} from "@ipo-stat/contracts";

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
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{ipo.name}</h1>
          <p className="text-sm capitalize text-slate-600">
            {ipo.offeringType} IPO · {ipo.status === "draft" ? "upcoming" : ipo.status}
          </p>
        </div>
        <SyntheticDataBadge />
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricStat label="Open date" value={ipo.openDate} />
        <MetricStat label="Close date" value={ipo.closeDate} />
        <MetricStat label="Lot size" value={`${ipo.lotSize} shares`} />
        {latestBand ? (
          <MetricStat
            label="Price band"
            value={`${formatPaiseAsInr(latestBand.priceLow)} – ${formatPaiseAsInr(latestBand.priceHigh)}`}
            asOf={latestBand.revisedAt}
          />
        ) : (
          <MetricStat label="Price band" value="Not yet announced" />
        )}
      </div>
    </Card>
  );
}
