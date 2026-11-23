import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@ipo-stat/ui";
import { PageContainer } from "@/components/PageContainer";
import {
  CurrentGmp,
  GmpHistory,
  IssueFacts,
  IssueTimeline,
  ListingResult,
  SubscriptionTable,
} from "@/components/research/IpoDetailSections";
import { GMP_DISCLAIMER, ResearchUnavailableNotice, SourceAttribution } from "@/components/research/ResearchStates";
import { researchClient } from "@/lib/research/client";
import { formatTimes, STATUS_LABELS } from "@/lib/research/format";

const card = "rounded-lg border border-paper-300 bg-white p-5 shadow-sm sm:p-6";
const heading = "font-display text-2xl font-semibold text-ink-950";

export const metadata: Metadata = { title: "IPO research" };

export default async function IpoDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await researchClient().detail(id);
  if (!result.ok && result.failure === "not-found") notFound();

  if (!result.ok) {
    return (
      <PageContainer>
        <div className={`${card} space-y-4`}>
          <h1 className={heading}>IPO research</h1>
          <ResearchUnavailableNotice failure={result.failure === "not-found" ? "invalid-response" : result.failure} />
          <Link href="/ipos" className="inline-flex min-h-6 items-center font-medium text-brand-800 underline underline-offset-2">
            Back to the IPO Explorer
          </Link>
        </div>
      </PageContainer>
    );
  }

  const { data: ipo, source } = result.value;
  return (
    <>
      <header className="bg-ink-950 text-paper-50">
        <div className="mx-auto max-w-page px-4 pb-10 pt-10 sm:px-6 lg:px-8">
          <p className="flex flex-wrap items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-ink-200">
            <span aria-hidden="true" className="h-px w-10 bg-brand-400" />
            IPO research
          </p>
          <h1 className="mt-4 font-display text-4xl font-semibold leading-tight">{ipo.name}</h1>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Badge tone="info">{ipo.board === "sme" ? "SME" : "Mainboard"}</Badge>
            <Badge>{STATUS_LABELS[ipo.status]}</Badge>
            {ipo.subscriptionTotalTimes !== null ? (
              <span className="text-sm text-ink-200">Subscribed {formatTimes(ipo.subscriptionTotalTimes)} overall</span>
            ) : null}
          </div>
        </div>
      </header>

      <PageContainer>
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="space-y-6">
            <section aria-labelledby="issue-heading" className={card}>
              <h2 id="issue-heading" className={`${heading} mb-5`}>Issue details</h2>
              <IssueFacts ipo={ipo} />
            </section>
            <section aria-labelledby="timeline-heading" className={card}>
              <h2 id="timeline-heading" className={`${heading} mb-5`}>Timeline</h2>
              <IssueTimeline ipo={ipo} />
            </section>
            <section aria-labelledby="subscription-heading" className={card}>
              <h2 id="subscription-heading" className={`${heading} mb-5`}>Subscription by category</h2>
              <SubscriptionTable subscription={ipo.subscription} />
            </section>
            <section aria-labelledby="gmp-history-heading" className={card}>
              <h2 id="gmp-history-heading" className={`${heading} mb-5`}>GMP history</h2>
              <GmpHistory name={ipo.name} history={ipo.gmpHistory} />
            </section>
          </div>

          <div className="space-y-6">
            <section aria-labelledby="gmp-heading" className={card}>
              <h2 id="gmp-heading" className={`${heading} mb-3`}>Latest GMP</h2>
              <CurrentGmp ipo={ipo} />
              <p className="mt-4 text-xs leading-relaxed text-ink-600">{GMP_DISCLAIMER}</p>
            </section>
            <section aria-labelledby="listing-heading" className={card}>
              <h2 id="listing-heading" className={`${heading} mb-3`}>Listing</h2>
              <ListingResult ipo={ipo} />
            </section>
            <section aria-labelledby="source-heading" className={card}>
              <h2 id="source-heading" className={`${heading} mb-3`}>Source</h2>
              <SourceAttribution source={source} sourceUrl={ipo.provenance.sourceUrl} />
            </section>
          </div>
        </div>
      </PageContainer>
    </>
  );
}
