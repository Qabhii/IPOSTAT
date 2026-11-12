import type { ReactNode } from "react";

/**
 * Shared loading/empty/error/stale presentational states, required across
 * every data-bearing view per docs/PRODUCT_SPEC.md's UI state requirements.
 */

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="py-8 text-center text-sm text-ink-600">
      {label}
    </div>
  );
}

/**
 * Text colour per surface tone, exported for contrast regression tests.
 * `dark` exists because ink-600 on a navy surface is 1.79:1 (Codex redesign
 * review, finding 1); ink-300 is 7.27:1 on ink-900.
 */
export const EMPTY_STATE_TONES = {
  light: "text-ink-600",
  dark: "text-ink-300",
} as const;

export function EmptyState({ message, tone = "light" }: { message: string; tone?: "light" | "dark" }) {
  return (
    <div role="status" className={`py-8 text-center text-sm ${EMPTY_STATE_TONES[tone]}`}>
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
    <p className="text-xs text-ink-600">
      As of {asOf}
      {children ? <> — {children}</> : null}
    </p>
  );
}
