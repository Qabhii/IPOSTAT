import type { ResearchDocument, ResearchSource } from "@ipo-stat/contracts";
import type { ResearchFailure } from "@/lib/research/client";
import { formatInstantIst } from "@/lib/research/format";

const MESSAGES: Record<Exclude<ResearchFailure, "not-found">, { title: string; body: string }> = {
  "not-connected": {
    title: "IPO data is not connected",
    body: "This environment is not connected to the IPO STAT research service, so no IPO records are shown. IPO STAT does not show estimated or substitute figures in their place.",
  },
  "provider-not-configured": {
    title: "No IPO data has been collected yet",
    body: "IPO STAT's research service is running, but no official records have been collected yet. No estimated or substitute figures are used.",
  },
  unavailable: {
    title: "IPO data is temporarily unavailable",
    body: "The research service could not be reached. Nothing is shown rather than substitute figures. Please try again shortly.",
  },
  "invalid-response": {
    title: "IPO data could not be verified",
    body: "The data received did not pass validation, so it is not shown.",
  },
};

/** One-line states for use inside a component (table, card) that keeps its layout. */
export const SHORT_STATE: Record<Exclude<ResearchFailure, "not-found">, string> = {
  "not-connected": "Live IPO data is not connected yet. No figures are shown.",
  "provider-not-configured": "Live IPO data is not connected yet. No figures are shown.",
  unavailable: "Live IPO data is temporarily unavailable. Please try again shortly.",
  "invalid-response": "IPO data could not be verified, so none is shown.",
};

/** Honest page-level state for a research request that did not return data. */
export function ResearchUnavailableNotice({
  failure,
  tone = "light",
}: {
  failure: Exclude<ResearchFailure, "not-found">;
  tone?: "light" | "dark";
}) {
  const message = MESSAGES[failure];
  const colours =
    tone === "dark" ? "border-ink-700 bg-ink-900 text-ink-200" : "border-paper-300 bg-paper-50 text-ink-700";
  return (
    <div role="status" data-research-state={failure} className={`rounded-md border p-4 text-sm ${colours}`}>
      <p className={`font-semibold ${tone === "dark" ? "text-paper-50" : "text-ink-950"}`}>{message.title}</p>
      <p className="mt-1 leading-relaxed">{message.body}</p>
    </div>
  );
}

/** "Not published" marker that never looks like a zero. */
export function MissingValue({ label = "Not published" }: { label?: string }) {
  return (
    <span className="text-ink-600">
      <span aria-hidden="true">—</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

const linkClass =
  "inline-flex min-h-6 items-center font-medium text-brand-800 underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700";

/** Source credit, last successful check and staleness. */
export function SourceAttribution({ source, sourceUrl }: { source: ResearchSource; sourceUrl?: string | null }) {
  const fetched = formatInstantIst(source.fetchedAt);
  return (
    <div className="space-y-1 text-xs leading-relaxed text-ink-600">
      <p>
        Source:{" "}
        <a href={source.attributionUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
          {source.providerName}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
        {sourceUrl ? (
          <>
            {" · "}
            <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
              Source page<span className="sr-only"> on {source.providerName} (opens in a new tab)</span>
            </a>
          </>
        ) : null}
        {fetched ? <> · Last checked {fetched}</> : null}
      </p>
      {source.stale ? (
        <p role="status" className="font-medium text-amber-800">
          These records are from the last successful check shown above and may be out of date.
        </p>
      ) : null}
    </div>
  );
}

/** Opens the official copy of a filing. The accessible name says which document it is. */
export function DocumentLink({ document }: { document: ResearchDocument }) {
  return (
    <a href={document.url} target="_blank" rel="noopener noreferrer" className={linkClass}>
      Open<span className="sr-only"> {document.title} (opens in a new tab)</span>
    </a>
  );
}

/** Explains the dash used for a missing figure in the IPO lists. */
export const MISSING_NOTE =
  "A dash (—) means the figure is not in the official documents IPO STAT holds for that issue. Price bands and lot sizes are usually announced only shortly before an issue opens. Listing dates marked “expected” are planned dates.";
