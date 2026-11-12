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

  const card = "rounded-lg border border-paper-300 bg-white p-5 shadow-sm sm:p-6";
  const heading = "font-display text-2xl font-semibold text-ink-950";

  return (
    <>
      <IpoDetailSummary ipo={ipo} priceBands={priceBands} />

      <PageContainer>
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <section aria-labelledby="subscription-heading" className={card}>
            <h2 id="subscription-heading" className={`${heading} mb-5`}>
              Subscription by category
            </h2>
            <SubscriptionBreakdown observations={subscriptions} />
          </section>

          <section aria-labelledby="gmp-heading" className={card}>
            <h2 id="gmp-heading" className={`${heading} mb-5`}>
              GMP history
            </h2>
            <GmpHistorySection ipoName={ipo.name} observations={gmpHistory} />
          </section>
        </div>

        <section aria-labelledby="methodology-heading" className={`${card} mt-6`}>
          <h2 id="methodology-heading" className={`${heading} mb-3`}>
            Source and methodology
          </h2>
          <p className="max-w-3xl text-sm leading-relaxed text-ink-600">
            All figures on this page are synthetic demo data generated for Stage 1 UI review. GMP is
            an indicative, unofficial research input, not an exchange quote, guaranteed allotment
            outcome, or return promise. Subscription figures marked &ldquo;Not yet available&rdquo;
            have not been observed yet — they are never treated as zero.
          </p>
        </section>
      </PageContainer>
    </>
  );
}
