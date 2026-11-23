import Link from "next/link";
import { ArchitecturalIllustration } from "./ArchitecturalIllustration";
import { ArrowRightIcon, NoteIcon } from "./icons";
import { researchClient } from "@/lib/research/client";
import { loadPreview } from "@/lib/research/preview";
import { ResearchPreview } from "./ResearchPreview";

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300";

export async function Hero() {
  const preview = await loadPreview(researchClient());
  return (
    <section aria-labelledby="hero-heading" className="relative isolate overflow-hidden bg-ink-950 text-paper-50">
      <ArchitecturalIllustration className="pointer-events-none absolute bottom-0 left-0 -z-10 h-[92%] w-auto max-w-none opacity-70 lg:opacity-100" />
      {/* Fade the illustration into the background behind the text. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-r from-ink-950/0 via-ink-950/70 to-ink-950"
      />

      <div className="mx-auto grid max-w-page items-center gap-12 px-4 pb-16 pt-14 sm:px-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.15fr)] lg:px-8 lg:pb-20 lg:pt-16">
        <div className="max-w-xl">
          <p className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-ink-200">
            <span aria-hidden="true" className="h-px w-10 bg-brand-400" />
            IPO research platform
          </p>
          <h1
            id="hero-heading"
            className="mt-6 font-display text-display-sm font-semibold text-paper-50 sm:text-display-md xl:text-display-lg"
          >
            Research IPOs with{" "}
            <em className="font-semibold text-brand-400">Clarity and Confidence</em> in India
          </h1>
          <p className="mt-6 max-w-lg text-base leading-relaxed text-ink-200 sm:text-lg">
            Follow price bands, category-wise subscription, and GMP history for Mainboard and SME
            IPOs in one research workspace, with every figure attributed to its source and
            time-stamped.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/ipos"
              className={`inline-flex min-h-12 items-center gap-2 rounded-md bg-brand-400 px-6 text-base font-semibold text-ink-950 transition-colors hover:bg-brand-300 ${focusRing}`}
            >
              Explore IPOs
              <ArrowRightIcon className="h-5 w-5" />
            </Link>
            {preview.kind === "ok" ? (
              <Link
                href={`/ipos/${preview.detail.data.id}`}
                className={`inline-flex min-h-12 items-center gap-2 rounded-md border border-paper-50/70 px-6 text-base font-semibold text-paper-50 transition-colors hover:bg-ink-800 ${focusRing}`}
              >
                <NoteIcon className="h-5 w-5" />
                View IPO Research
              </Link>
            ) : null}
          </div>
        </div>

        <ResearchPreview preview={preview} />
      </div>
    </section>
  );
}
