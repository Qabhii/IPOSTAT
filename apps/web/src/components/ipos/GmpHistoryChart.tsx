import { DataTable, SyntheticDataBadge, TrendChart } from "@ipo-stat/ui";
import { formatPaiseAsInr, type GmpObservation, type Paise } from "@ipo-stat/contracts";

export function GmpHistorySection({
  ipoName,
  observations,
}: {
  ipoName: string;
  observations: GmpObservation[];
}) {
  // `observedAt` is always present (it's the observation attempt's real
  // temporal position, see GmpObservation in ipo.ts), so the chart's x-axis
  // ordering and gap placement reflect each point's actual recorded time,
  // not a value-only ordering that would push unavailable points out of
  // their real position.
  const points = observations.map((obs) => ({
    label: obs.observedAt,
    value: obs.gmp.status === "available" ? (obs.gmp.value as number) : null,
  }));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-slate-600">Chart</h3>
        <SyntheticDataBadge />
      </div>
      <TrendChart
        title={`GMP history for ${ipoName}`}
        description="Synthetic, indicative grey market premium observations over time. Gaps in the line mean the observation is unavailable, not zero."
        points={points}
        valueFormatter={(value) => formatPaiseAsInr(value as Paise)}
      />
      <h3 className="text-sm font-medium text-slate-600">Observations</h3>
      <DataTable
        caption={`GMP observations table for ${ipoName}`}
        emptyMessage="No GMP observations recorded for this IPO."
        rows={observations}
        rowKey={(_obs, index) => `gmp-${index}`}
        columns={[
          {
            key: "observedAt",
            header: "Observed at",
            render: (obs) => obs.observedAt,
          },
          {
            key: "value",
            header: "GMP",
            align: "right",
            render: (obs) =>
              obs.gmp.status === "available" ? (
                formatPaiseAsInr(obs.gmp.value)
              ) : (
                <span className="italic text-slate-600">Unavailable — {obs.gmp.reason}</span>
              ),
          },
        ]}
      />
    </div>
  );
}
