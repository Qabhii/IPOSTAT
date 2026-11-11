import type { ReactNode } from "react";

export interface BadgeProps {
  children: ReactNode;
  tone?: "neutral" | "warning" | "info";
}

const TONE_CLASSES: Record<NonNullable<BadgeProps["tone"]>, string> = {
  neutral: "bg-slate-100 text-slate-700",
  warning: "bg-amber-100 text-amber-800",
  info: "bg-brand-50 text-brand-800",
};

export function Badge({ children, tone = "neutral" }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${TONE_CLASSES[tone]}`}
    >
      {children}
    </span>
  );
}

/** Must accompany every view of synthetic/demo data per docs/PRODUCT_SPEC.md. */
export function SyntheticDataBadge() {
  return (
    <Badge tone="warning">
      <span role="img" aria-hidden="true">
        ⚠
      </span>
      <span className="ml-1">Synthetic demo data — not real market information</span>
    </Badge>
  );
}
