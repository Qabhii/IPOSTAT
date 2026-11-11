import { MetricStat } from "@ipo-stat/ui";
import type { SubscriptionObservation } from "@ipo-stat/contracts";

const CATEGORY_LABEL: Record<SubscriptionObservation["category"], string> = {
  retail: "Retail",
  nii: "NII",
  qib: "QIB",
};

export function SubscriptionBreakdown({ observations }: { observations: SubscriptionObservation[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {observations.map((obs) => (
        <MetricStat
          key={obs.category}
          label={CATEGORY_LABEL[obs.category]}
          value={
            obs.subscription.status === "available"
              ? `${obs.subscription.value}x subscribed`
              : "Not yet available"
          }
          asOf={obs.subscription.status === "available" ? obs.subscription.observedAt : undefined}
        />
      ))}
    </div>
  );
}
