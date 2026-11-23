import type { ResearchSubscription } from "@ipo-stat/contracts";
import { formatTimes } from "@/lib/research/format";

const TONES = {
  light: { label: "text-ink-700", value: "text-ink-900", muted: "text-ink-600", track: "bg-paper-200", bar: "bg-brand-600" },
  dark: { label: "text-ink-200", value: "text-paper-50", muted: "text-ink-300", track: "bg-ink-800", bar: "bg-brand-400" },
} as const;

/**
 * Subscription by investor category as bars (the original research design),
 * built only from categories the provider published, in its order. A blank
 * published figure is labelled, never drawn as zero. Bar widths are relative
 * to the largest published multiple; the exact published text is shown.
 */
export function SubscriptionBars({
  subscription,
  tone = "light",
}: {
  subscription: ResearchSubscription;
  tone?: "light" | "dark";
}) {
  const colors = TONES[tone];
  const numeric = subscription.categories.flatMap((c) => (c.times === null ? [] : [Number(c.times)]));
  const scale = Math.max(...numeric, 1);
  return (
    <ul className="space-y-3">
      {subscription.categories.map((c) => {
        const value = c.times === null ? null : Number(c.times);
        return (
          <li key={c.key} className="grid grid-cols-[minmax(3.25rem,auto)_1fr_auto] items-center gap-x-3 text-sm">
            <span className={`font-medium ${colors.label}`} title={c.label}>
              {c.key === "TOTAL" ? "Total" : c.key.replace(/_/g, " ")}
            </span>
            <span aria-hidden="true" className={`h-2 rounded-full ${value !== null ? colors.track : ""}`}>
              {value !== null ? (
                <span className={`block h-full rounded-full ${colors.bar}`} style={{ width: `${Math.min(100, (value / scale) * 100)}%` }} />
              ) : null}
            </span>
            <span className={`tabular text-right font-semibold ${value !== null ? colors.value : colors.muted}`}>
              {c.times !== null ? (
                <>
                  {formatTimes(c.times)}
                  <span className="sr-only"> subscribed ({c.label})</span>
                </>
              ) : (
                <>
                  Not published<span className="sr-only"> ({c.label})</span>
                </>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
