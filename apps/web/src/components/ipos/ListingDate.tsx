import type { ResearchIpo } from "@ipo-stat/contracts";
import { MissingValue } from "@/components/research/ResearchStates";
import { formatDate } from "@/lib/research/format";

/** Listing date, marked "expected" until a published result confirms it. */
export function ListingDate({ ipo }: { ipo: ResearchIpo }) {
  const date = formatDate(ipo.listingDate);
  if (!date) return ipo.listingConfirmed ? <span>Listed</span> : <MissingValue label="Not announced" />;
  return (
    <span className="whitespace-nowrap">
      {date}
      {ipo.listingConfirmed ? null : <span className="text-xs text-ink-600"> (expected)</span>}
    </span>
  );
}
