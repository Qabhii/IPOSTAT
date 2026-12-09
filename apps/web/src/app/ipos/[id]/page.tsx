import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ResearchIpoDetail } from "@ipo-stat/contracts";
import { MetricStat } from "@ipo-stat/ui";
import { PageContainer } from "@/components/PageContainer";
import { CurrentGmp, GmpHistory, IssueFacts, IssueTimeline, ListingResult } from "@/components/research/IpoDetailSections";
import { GMP_DISCLAIMER, ResearchUnavailableNotice, SourceAttribution } from "@/components/research/ResearchStates";
import { SubscriptionBars } from "@/components/research/SubscriptionBars";
import { researchClient } from "@/lib/research/client";
import { formatDate, formatInstantIst, formatPriceBand, formatTimes, STATUS_LABELS } from "@/lib/research/format";

export const metadata: Metadata = { title: "IPO research" };

const card = "rounded-lg border border-paper-300 bg-white p-5 shadow-sm sm:p-6";
const heading = "font-display text-2xl font-semibold text-ink-950";
const crumbLink =
  "inline-flex min-h-6 items-center rounded-sm text-ink-200 underline-offset-4 hover:text-brand-300 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-400";

function SummaryBand({ ipo }: { ipo: ResearchIpoDetail | null }) {
  return (
    <header className="bg-ink-950 text-paper-50">
      <div className="mx-auto max-w-page px-4 pb-10 pt-8 sm:px-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="text-sm text-ink-300">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link href="/ipos" className={crumbLink}>
                IPO Explorer
              </Link>
            </li>
            <li aria-hidden="true">›</li>
            <li aria-current="page" className="text-ink-300">
              {ipo ? ipo.name : "IPO research"}
            </li>
          </ol>
        </nav>
        <h1 className="mt-4 font-display text-3xl font-semibold leading-tight sm:text-4xl">{ipo ? ipo.name : "IPO research"}</h1>
        {ipo ? (
          <>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-ink-800 px-2.5 py-0.5 text-xs font-medium text-ink-100">
                {ipo.board === "sme" ? "SME" : "Mainboard"} IPO
              </span>
              <span className="rounded-full bg-brand-900 px-2.5 py-0.5 text-xs font-medium text-brand-200">{STATUS_LABELS[ipo.status]}</span>
              {ipo.subscriptionTotalTimes !== null ? (
                <span className="text-xs text-ink-300">Subscribed {formatTimes(ipo.subscriptionTotalTimes)} overall</span>
              ) : null}
            </div>
            <div className="mt-8 grid gap-6 rounded-lg border border-ink-800 bg-ink-900 p-5 sm:grid-cols-2 lg:grid-cols-4">
              <MetricStat tone="dark" label="Price band" value={formatPriceBand(ipo.priceBand) ?? "Not announced"} />
              <MetricStat tone="dark" label="Lot size" value={ipo.lotSize === null ? "Not announced" : `${ipo.lotSize.toLocaleString("en-IN")} shares`} />
              <MetricStat tone="dark" label="Open date" value={formatDate(ipo.openDate) ?? "Not announced"} />
              <MetricStat tone="dark" label="Close date" value={formatDate(ipo.closeDate) ?? "Not announced"} />
            </div>
          </>
        ) : null}
      </div>
    </header>
  );
}

export default async function IpoDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await researchClient().detail(id);
  if (!result.ok && result.failure === "not-found") notFound();

  if (!result.ok) {
    return (
      <>
        <SummaryBand ipo={null} />
        <PageContainer>
          <div className={card}>
            <ResearchUnavailableNotice failure={result.failure === "not-found" ? "invalid-response" : result.failure} />
          </div>
        </PageContainer>
      </>
    );
  }

  const { data: ipo, source } = result.value;
  const subscription = ipo.subscription;
  const updated = formatInstantIst(source.fetchedAt);
  return (
    <>
      <SummaryBand ipo={ipo} />
      <PageContainer>
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <div className="space-y-6">
            <section aria-labelledby="subscription-heading" className={card}>
              <h2 id="subscription-heading" className={`${heading} mb-5`}>
                Subscription by category
              </h2>
              {subscription.status === "available" && subscription.value.categories.length > 0 ? (
                <>
                  <SubscriptionBars subscription={subscription.value} />
                  <p className="mt-4 text-xs text-ink-600">
                    {subscription.value.observedAt
                      ? `Exchange figures as of ${formatInstantIst(subscription.value.observedAt)}.`
                      : "Observation time not published."}
                  </p>
                </>
              ) : (
                <p role="status" className="text-sm text-ink-600">
                  {subscription.status === "not-in-plan"
                    ? "Category-wise subscription is not included in IPO STAT's current data plan."
                    : subscription.status === "unavailable"
                      ? "Subscription figures are unavailable from the provider right now."
                      : "Bidding figures have not been published yet."}
                </p>
              )}
            </section>
            <section aria-labelledby="dates-heading" className={card}>
              <h2 id="dates-heading" className={`${heading} mb-5`}>
                Important dates
              </h2>
              <IssueTimeline ipo={ipo} />
              <div className="mt-5 border-t border-paper-200 pt-5">
                <h3 className="mb-3 text-sm font-semibold text-ink-950">Listing</h3>
                <ListingResult ipo={ipo} />
              </div>
            </section>
          </div>

          <section aria-labelledby="gmp-heading" className={card}>
            <h2 id="gmp-heading" className={`${heading} mb-5`}>
              GMP history
            </h2>
            <div className="mb-6">
              <CurrentGmp ipo={ipo} />
            </div>
            <GmpHistory name={ipo.name} history={ipo.gmpHistory} />
          </section>
        </div>

        <section aria-labelledby="issue-heading" className={`${card} mt-6`}>
          <h2 id="issue-heading" className={`${heading} mb-5`}>
            Issue details
          </h2>
          <IssueFacts ipo={ipo} />
        </section>

        <section aria-labelledby="methodology-heading" className={`${card} mt-6`}>
          <h2 id="methodology-heading" className={`${heading} mb-3`}>
            Source and methodology
          </h2>
          <div className="max-w-3xl space-y-3 text-sm leading-relaxed text-ink-600">
            <SourceAttribution source={source} sourceUrl={ipo.provenance.sourceUrl} />
            <p>
              Figures are shown as the provider published them{updated ? `, as of ${updated}` : ""}. Values the provider
              has not published are marked as missing and are never treated as zero. {GMP_DISCLAIMER}
            </p>
          </div>
        </section>
      </PageContainer>
    </>
  );
}
