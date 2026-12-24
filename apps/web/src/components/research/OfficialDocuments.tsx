import type { ResearchCitation, ResearchDocument, ResearchIpoDetail } from "@ipo-stat/contracts";
import { DataTable } from "@ipo-stat/ui";
import { DOCUMENT_LABELS, FACT_LABELS, formatDate } from "@/lib/research/format";
import { DocumentLink, MissingValue } from "./ResearchStates";

/** Offer documents filed for this issue. Earlier versions stay in the list. */
export function OfficialDocuments({ documents }: { documents: ResearchDocument[] }) {
  if (documents.length === 0) {
    return (
      <p role="status" className="text-sm text-ink-600">
        No filing for this company is in the official lists IPO STAT holds.
      </p>
    );
  }
  return (
    <DataTable
      caption="Offer documents filed for this issue"
      emptyMessage="No documents."
      rows={documents}
      rowKey={(d) => d.url}
      columns={[
        {
          key: "type",
          header: "Document",
          render: (d) => (
            <span className="font-medium text-ink-900">
              {DOCUMENT_LABELS[d.type]}
              {d.version > 1 ? <span className="font-normal text-ink-600"> (version {d.version})</span> : null}
            </span>
          ),
        },
        { key: "filed", header: "Filed", render: (d) => <span className="whitespace-nowrap">{formatDate(d.filedOn) ?? <MissingValue />}</span> },
        { key: "source", header: "Source", render: (d) => d.sourceName },
        { key: "link", header: "Official copy", render: (d) => <DocumentLink document={d} /> },
      ]}
    />
  );
}

function factLabel(field: string): string {
  const [id = "", detail] = field.split(/[:@]/);
  const label = FACT_LABELS[id] ?? id;
  return detail ? `${label} (${detail.replace(/_/g, " ")})` : label;
}

/** Where each displayed figure was read, grouped by document. */
export function FactSources({ ipo }: { ipo: ResearchIpoDetail }) {
  const byUrl = new Map<string, ResearchCitation[]>();
  for (const c of ipo.citations) byUrl.set(c.url, [...(byUrl.get(c.url) ?? []), c]);
  if (byUrl.size === 0) return null;
  return (
    <details className="text-sm">
      <summary className="min-h-6 cursor-pointer font-semibold text-brand-800">Where each figure comes from</summary>
      <div className="mt-3 space-y-4">
        {[...byUrl].map(([url, rows]) => (
          <div key={url}>
            <a href={url} target="_blank" rel="noopener noreferrer" className="break-all font-medium text-brand-800 underline underline-offset-2">
              {url}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
            <dl className="mt-2 space-y-1">
              {rows.map((c) => (
                <div key={c.field} className="flex flex-wrap gap-x-2">
                  <dt className="font-medium text-ink-900">{factLabel(c.field)}:</dt>
                  <dd>{c.locator ?? "location not recorded"}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </details>
  );
}
