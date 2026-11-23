import type { ResearchGmp, ResearchSource } from "@ipo-stat/contracts";
import type { ResearchFailure } from "@/lib/research/client";
import { formatGmpAmount, formatInstantIst, formatPercent } from "@/lib/research/format";

const MESSAGES: Record<Exclude<ResearchFailure, "not-found">, { title: string; body: string }> = {
  "not-connected": {
    title: "IPO data is not connected",
    body: "This environment is not connected to the IPO STAT research service, so no IPO records are shown. IPO STAT never shows demo or substitute figures in their place.",
  },
  "provider-not-configured": {
    title: "No authorized data provider connected yet",
    body: "The research service is running, but no licensed IPO data provider is connected. The IPO Guru API integration is built and awaits an owner-approved plan and key. Until then no IPO records are shown, and no demo or substitute figures are used.",
  },
  unavailable: {
    title: "IPO data is temporarily unavailable",
    body: "The data provider could not be reached and no recent copy is available. Nothing is shown rather than outdated or substitute figures. Please try again shortly.",
  },
  "invalid-response": {
    title: "IPO data could not be verified",
    body: "The data received did not pass validation, so it is not shown.",
  },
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

/** Provider credit (required by IPO Guru's API terms), fetch time and staleness. */
export function SourceAttribution({ source, sourceUrl }: { source: ResearchSource; sourceUrl?: string | null }) {
  const fetched = formatInstantIst(source.fetchedAt);
  return (
    <div className="space-y-1 text-xs leading-relaxed text-ink-600">
      <p>
        Data by{" "}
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
        {fetched ? <> · Last updated {fetched}</> : null}
      </p>
      {source.stale ? (
        <p role="status" className="font-medium text-amber-800">
          The provider is not responding; these figures are from the last successful update shown above and may be out of date.
        </p>
      ) : null}
    </div>
  );
}

/** Latest GMP for a table cell: signed amount, percentage and the unofficial label. */
export function GmpCell({ gmp }: { gmp: ResearchGmp | null }) {
  if (!gmp) return <MissingValue label="No GMP reported" />;
  const observed = gmp.observedAt ? formatInstantIst(gmp.observedAt) : null;
  return (
    <span className="whitespace-nowrap">
      <span className="font-medium text-ink-900">{formatGmpAmount(gmp)}</span>
      {gmp.percentage !== null ? <span className="text-ink-600"> ({formatPercent(gmp.percentage)})</span> : null}
      <span className="sr-only">
        {" "}
        unofficial grey market premium{observed ? `, reported ${observed}` : ""}
      </span>
    </span>
  );
}

export const GMP_DISCLAIMER =
  "GMP (grey market premium) is unofficial and unregulated. It is not published by any exchange or regulator, does not predict or guarantee listing price or listing gains, and is not investment advice.";
