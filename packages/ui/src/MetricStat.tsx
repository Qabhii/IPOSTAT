import type { ReactNode } from "react";

export interface MetricStatProps {
  label: string;
  value: ReactNode;
  asOf?: string;
  /** `dark` for use on navy (ink) surfaces, `light` for paper/white surfaces. */
  tone?: "light" | "dark";
}

const TONES = {
  light: { label: "text-ink-600", value: "text-ink-900", asOf: "text-ink-600" },
  dark: { label: "text-ink-300", value: "text-paper-50", asOf: "text-ink-300" },
} as const;

export function MetricStat({ label, value, asOf, tone = "light" }: MetricStatProps) {
  const colors = TONES[tone];
  return (
    <div className="flex flex-col gap-1">
      <span className={`text-xs font-medium uppercase tracking-wide ${colors.label}`}>{label}</span>
      <span className={`tabular text-lg font-semibold ${colors.value}`}>{value}</span>
      {asOf ? <span className={`text-xs ${colors.asOf}`}>As of {asOf}</span> : null}
    </div>
  );
}
