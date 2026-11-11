import type { ReactNode } from "react";

/**
 * Shared loading/empty/error/stale presentational states, required across
 * every data-bearing view per docs/PRODUCT_SPEC.md's UI state requirements.
 */

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="py-8 text-center text-sm text-slate-600">
      {label}
    </div>
  );
}

export function EmptyState({ message }: { message: string }) {
  return (
    <div role="status" className="py-8 text-center text-sm text-slate-600">
      {message}
    </div>
  );
}

export function ErrorState({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800"
    >
      {message}
    </div>
  );
}

export function StaleDataNotice({ asOf, children }: { asOf: string; children?: ReactNode }) {
  return (
    <p className="text-xs text-slate-600">
      As of {asOf}
      {children ? <> — {children}</> : null}
    </p>
  );
}
