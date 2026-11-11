import { notFound } from "next/navigation";
import {
  SYNTHETIC_GMP,
  SYNTHETIC_IPOS,
  SYNTHETIC_PRICE_BANDS,
  SYNTHETIC_SUBSCRIPTIONS,
  sortGmpHistoryChronologically,
} from "@ipo-stat/contracts";
import { GmpHistorySection } from "@/components/ipos/GmpHistoryChart";
import { IpoDetailSummary } from "@/components/ipos/IpoDetailSummary";
import { SubscriptionBreakdown } from "@/components/ipos/SubscriptionBreakdown";
import { PageContainer } from "@/components/PageContainer";

export default async function IpoDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ipo = SYNTHETIC_IPOS.find((candidate) => candidate.id === id);
  if (!ipo) {
    notFound();
  }

  const priceBands = SYNTHETIC_PRICE_BANDS.filter((band) => band.ipoId === id);
  const subscriptions = SYNTHETIC_SUBSCRIPTIONS.filter((obs) => obs.ipoId === id);
  const gmpHistory = sortGmpHistoryChronologically(SYNTHETIC_GMP.filter((obs) => obs.ipoId === id));

  return (
    <PageContainer>
    <div className="space-y-8">
      <IpoDetailSummary ipo={ipo} priceBands={priceBands} />

      <section aria-labelledby="subscription-heading" className="space-y-3">
        <h2 id="subscription-heading" className="text-xl font-semibold text-slate-900">
          Subscription by category
        </h2>
        <SubscriptionBreakdown observations={subscriptions} />
      </section>

      <section aria-labelledby="gmp-heading" className="space-y-3">
        <h2 id="gmp-heading" className="text-xl font-semibold text-slate-900">
          GMP history
        </h2>
        <GmpHistorySection ipoName={ipo.name} observations={gmpHistory} />
      </section>

      <section aria-labelledby="methodology-heading" className="space-y-2">
        <h2 id="methodology-heading" className="text-xl font-semibold text-slate-900">
          Source and methodology
        </h2>
        <p className="max-w-2xl text-sm text-slate-600">
          All figures on this page are synthetic demo data generated for Stage 1 UI
          review. GMP is an indicative, unofficial research input, not an exchange
          quote, guaranteed allotment outcome, or return promise. Subscription figures
          marked &ldquo;Not yet available&rdquo; have not been observed yet — they are
          never treated as zero.
        </p>
      </section>
    </div>
    </PageContainer>
  );
}
