import type { ReactNode } from "react";
import { SyntheticDataBadge } from "./Badge";

export interface MetricStatProps {
  label: string;
  value: ReactNode;
  asOf?: string;
  isSynthetic?: boolean;
}

export function MetricStat({ label, value, asOf, isSynthetic }: MetricStatProps) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium uppercase tracking-wide text-slate-600">{label}</span>
      <span className="text-lg font-semibold text-slate-900">{value}</span>
      {asOf ? <span className="text-xs text-slate-600">As of {asOf}</span> : null}
      {isSynthetic ? <SyntheticDataBadge /> : null}
    </div>
  );
}
