import type { Metadata } from "next";
import Link from "next/link";
import type { RawExplorerParams } from "@ipo-stat/contracts";
import { DataTable, FilterBar, Pagination } from "@ipo-stat/ui";
import { ExplorerHeader } from "@/components/ipos/ExplorerHeader";
import { PageContainer } from "@/components/PageContainer";
import { DocumentLink, MissingValue, SHORT_STATE, SourceAttribution } from "@/components/research/ResearchStates";
import { researchClient, type FilingStage } from "@/lib/research/client";
import { DOCUMENT_LABELS, formatDate } from "@/lib/research/format";

export const metadata: Metadata = {
  title: "Official filings",
  description: "Draft offer documents, red herring prospectuses and prospectuses of Indian IPOs, linked to the official copies at SEBI.",
};

const STAGES: Array<{ value: FilingStage | null; label: string }> = [
  { value: null, label: "All" },
  { value: "draft", label: "Drafts (DRHP)" },
  { value: "rhp", label: "Red herring (RHP)" },
  { value: "prospectus", label: "Prospectus" },
];

function filingsHref(stage: FilingStage | null, page = 1): string {
  const params = new URLSearchParams();
  if (stage) params.set("stage", stage);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `/ipos/filings?${qs}` : "/ipos/filings";
}

export default async function FilingsPage({ searchParams }: { searchParams: Promise<RawExplorerParams> }) {
  const raw = await searchParams;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const stage = STAGES.find((s) => s.value !== null && s.value === first(raw.stage))?.value ?? null;
  const pageText = first(raw.page);
  const page = /^[1-9]\d{0,3}$/.test(pageText) ? Number(pageText) : 1;
  const result = await researchClient().filings({ ...(stage ? { stage } : {}), page, pageSize: 25 });

  return (
    <>
      <ExplorerHeader
        active="/ipos/filings"
        title="Official filings"
        intro="Offer documents companies have filed with SEBI for a public issue, newest first. Each link opens the official copy."
      />
      <PageContainer>
        <div className="space-y-6">
          <section aria-label="Filter" className="rounded-lg border border-paper-300 bg-white p-5 shadow-sm sm:p-6">
            <FilterBar
              groups={[{ legend: "Document", options: STAGES.map((s) => ({ label: s.label, href: filingsHref(s.value), active: s.value === stage })) }]}
            />
            <p className="mt-4 max-w-3xl text-sm leading-relaxed text-ink-600">
              A draft filing does not mean an offer has been approved or scheduled. Companies with announced dates are in the{" "}
              <Link href="/ipos" className="inline-flex min-h-6 items-center font-medium text-brand-800 underline underline-offset-2">
                IPO list
              </Link>
              .
            </p>
          </section>

          <section aria-labelledby="filings-heading" className="rounded-lg border border-paper-300 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="filings-heading" className="font-display text-2xl font-semibold text-ink-950">
                Filings
              </h2>
              {result.ok ? <p className="text-sm text-ink-600">{result.value.page.totalItems} documents</p> : null}
            </div>
            <DataTable
              caption="Offer documents filed with SEBI, newest first"
              emptyMessage={result.ok ? "No filings match." : SHORT_STATE[result.failure === "not-found" ? "invalid-response" : result.failure]}
              rows={result.ok ? result.value.data : []}
              rowKey={(f) => f.url}
              columns={[
                { key: "filed", header: "Filed", render: (f) => <span className="whitespace-nowrap">{formatDate(f.filedOn) ?? <MissingValue />}</span> },
                {
                  key: "company",
                  header: "Company",
                  render: (f) =>
                    f.ipoId ? (
                      <Link href={`/ipos/${f.ipoId}`} className="inline-flex min-h-6 items-center font-medium text-brand-800 underline-offset-2 hover:underline">
                        {f.company}
                      </Link>
                    ) : (
                      <span className="font-medium text-ink-900">{f.company}</span>
                    ),
                },
                { key: "type", header: "Document", render: (f) => DOCUMENT_LABELS[f.type] },
                { key: "link", header: "Official copy", render: (f) => <DocumentLink document={f} /> },
              ]}
            />
            {result.ok ? (
              <div className="mt-5 space-y-4 border-t border-paper-200 pt-5">
                <Pagination page={result.value.page.page} totalPages={result.value.page.totalPages} buildHref={(p) => filingsHref(stage, p)} />
                <SourceAttribution source={result.value.source} />
              </div>
            ) : null}
          </section>
        </div>
      </PageContainer>
    </>
  );
}
