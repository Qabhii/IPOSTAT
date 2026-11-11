"use client";

import { ErrorState } from "@ipo-stat/ui";
import { PageContainer } from "@/components/PageContainer";

/**
 * Next.js error boundary for unexpected runtime errors under /ipos and
 * /ipos/[id] (e.g. a bug in rendering, not a missing/invalid id — that's
 * the separate not-found.tsx path, which this file does not affect).
 * Must be a Client Component per Next's error.tsx contract.
 */
export default function IposError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <PageContainer>
    <div className="space-y-4">
      <ErrorState message="Something went wrong loading this page. This is a synthetic demo environment — your data is not affected." />
      <button
        type="button"
        onClick={reset}
        className="rounded-md border border-slate-300 px-3 py-1.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
      >
        Try again
      </button>
    </div>
    </PageContainer>
  );
}
