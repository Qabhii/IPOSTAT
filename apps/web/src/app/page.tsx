import Link from "next/link";
import { SYNTHETIC_IPOS } from "@ipo-stat/contracts";
import { Badge, Card, SyntheticDataBadge } from "@ipo-stat/ui";
import { PageContainer } from "@/components/PageContainer";

const PREVIEW_COUNT = 3;

export default function LandingPage() {
  return (
    <PageContainer>
    <div className="space-y-10">
      <section aria-labelledby="hero-heading" className="space-y-4">
        <h1 id="hero-heading" className="text-3xl font-bold text-slate-900">
          IPO STAT
        </h1>
        <p className="max-w-2xl text-slate-600">
          A research platform for Indian IPO and listed-stock analytics —
          discover offerings, inspect source-attributed information, and
          compare research signals. This is a Stage 1 UI prototype: every
          figure on this site is synthetic demo data for interface review
          only.
        </p>
        <div role="note" className="max-w-2xl rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          No real IPO, price, subscription, or GMP data is present anywhere
          in this prototype. No accounts, lending, applications, or live
          market feeds exist yet.
        </div>
      </section>

      <section aria-labelledby="preview-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="preview-heading" className="text-xl font-semibold text-slate-900">
            Sample IPO list (preview)
          </h2>
          <SyntheticDataBadge />
        </div>
        <ul className="grid gap-3 sm:grid-cols-2">
          {SYNTHETIC_IPOS.slice(0, PREVIEW_COUNT).map((ipo) => (
            <li key={ipo.id}>
              <Card>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-medium text-slate-900">{ipo.name}</h3>
                  <Badge tone="info">{ipo.offeringType.toUpperCase()}</Badge>
                </div>
                <p className="mt-1 text-sm capitalize text-slate-600">
                  Status: {ipo.status}
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  {ipo.openDate} – {ipo.closeDate}
                </p>
              </Card>
            </li>
          ))}
        </ul>
        <Link
          href="/ipos"
          className="inline-flex items-center rounded-sm text-sm font-medium text-brand-800 underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
        >
          View all IPOs →
        </Link>
      </section>
    </div>
    </PageContainer>
  );
}
