import Link from "next/link";
import type { ResearchIpo } from "@ipo-stat/contracts";
import { MissingValue } from "@/components/research/ResearchStates";
import { formatCrore, formatDate, formatPriceBand, formatRupees, STATUS_LABELS } from "@/lib/research/format";
import { ListingDate } from "./ListingDate";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-xs font-semibold uppercase tracking-wider text-ink-600">{label}</dt>
      <dd className="text-right text-sm text-ink-900">{children}</dd>
    </div>
  );
}

/** Phone presentation of the IPO catalogue: one card per IPO instead of a wide table. */
export function IpoCardList({ rows, emptyMessage }: { rows: ResearchIpo[]; emptyMessage: string }) {
  if (rows.length === 0) {
    return (
      <p role="status" className="py-8 text-center text-sm text-ink-600">
        {emptyMessage}
      </p>
    );
  }
  return (
    <ul aria-label="IPO list" className="divide-y divide-paper-200">
      {rows.map((ipo) => (
        <li key={ipo.id} className="space-y-3 py-4">
          <div className="flex items-start justify-between gap-3">
            <Link href={`/ipos/${ipo.id}`} className="inline-flex min-h-6 items-center font-semibold text-brand-800 underline-offset-2 hover:underline">
              {ipo.name}
            </Link>
            <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-800">
              {ipo.board === "sme" ? "SME" : "Mainboard"} · {STATUS_LABELS[ipo.status]}
            </span>
          </div>
          <dl className="space-y-1.5">
            <Row label="Dates">
              {ipo.openDate && ipo.closeDate ? `${formatDate(ipo.openDate)} – ${formatDate(ipo.closeDate)}` : <MissingValue label="Not available" />}
            </Row>
            <Row label="Price band">{formatPriceBand(ipo.priceBand) ?? <MissingValue label="Not available" />}</Row>
            <Row label="Lot size">{ipo.lotSize === null ? <MissingValue label="Not available" /> : `${ipo.lotSize.toLocaleString("en-IN")} shares`}</Row>
            <Row label="Issue size">{ipo.issueSizeCrore === null ? <MissingValue /> : formatCrore(ipo.issueSizeCrore)}</Row>
            <Row label="Issue price">{ipo.issuePricePaise === null ? <MissingValue label="Not fixed yet" /> : formatRupees(ipo.issuePricePaise)}</Row>
            <Row label="Listing">
              <ListingDate ipo={ipo} />
            </Row>
          </dl>
        </li>
      ))}
    </ul>
  );
}
