import type { SubscriptionCategory, SubscriptionObservation } from "@ipo-stat/contracts";
import { formatMultiple, formatTimestamp } from "@/lib/format";

const CATEGORY_LABEL: Record<SubscriptionCategory, string> = { qib: "QIB", nii: "NII", retail: "Retail" };
const CATEGORY_ORDER: SubscriptionCategory[] = ["qib", "nii", "retail"];

const TONES = {
  light: {
    label: "text-ink-700",
    value: "text-ink-900",
    muted: "text-ink-600",
    track: "bg-paper-200",
    bar: "bg-brand-600",
  },
  dark: {
    label: "text-ink-200",
    value: "text-paper-50",
    muted: "text-ink-300",
    track: "bg-ink-800",
    bar: "bg-brand-400",
  },
} as const;

/**
 * Category-wise subscription as labelled bars. Bar length is relative to
 * the largest available multiple for this IPO and is decorative
 * (aria-hidden); the number beside it is the data. A category with no
 * observation, or an unavailable one, shows "Not yet available" and no bar
 * — never a zero-length bar that could be read as 0×.
 */
export function SubscriptionBreakdown({
  observations,
  tone = "light",
  showAsOf = true,
}: {
  observations: SubscriptionObservation[];
  tone?: "light" | "dark";
  showAsOf?: boolean;
}) {
  const colors = TONES[tone];
  const availableValues = observations.flatMap((o) =>
    o.subscription.status === "available" ? [o.subscription.value as number] : [],
  );
  const scale = Math.max(...availableValues, 1);

  return (
    <ul className="space-y-3">
      {CATEGORY_ORDER.map((category) => {
        const subscription = observations.find((o) => o.category === category)?.subscription;
        const value = subscription?.status === "available" ? (subscription.value as number) : null;
        return (
          <li key={category} className="grid grid-cols-[3.25rem_1fr_auto] items-center gap-x-3 gap-y-0.5 text-sm">
            <span className={`font-medium ${colors.label}`}>{CATEGORY_LABEL[category]}</span>
            <span aria-hidden="true" className={`h-2 rounded-full ${value !== null ? colors.track : ""}`}>
              {value !== null ? (
                <span
                  className={`block h-full rounded-full ${colors.bar}`}
                  style={{ width: `${Math.min(100, (value / scale) * 100)}%` }}
                />
              ) : null}
            </span>
            <span className={`tabular text-right font-semibold ${value !== null ? colors.value : colors.muted}`}>
              {value !== null ? (
                <>
                  <span>{formatMultiple(value)}</span>
                  <span className="sr-only"> subscribed</span>
                </>
              ) : (
                "Not yet available"
              )}
            </span>
            {showAsOf && subscription?.status === "available" ? (
              <span className={`col-start-2 col-end-4 text-xs ${colors.muted}`}>
                As of {formatTimestamp(subscription.observedAt)}
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
