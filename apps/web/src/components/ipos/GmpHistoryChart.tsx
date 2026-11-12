import { DataTable, TrendChart } from "@ipo-stat/ui";
import { formatPaiseAsInr, type GmpObservation, type Paise } from "@ipo-stat/contracts";
import { formatCalendarDate, formatTimestamp } from "@/lib/format";

/**
 * GMP history chart plus the observations table that backs it. The table
 * is the full textual record; the chart is a visual summary of it.
 */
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
    <div className="space-y-6">
      <TrendChart
        title={`GMP history for ${ipoName}`}
        description="Synthetic, indicative grey market premium observations over time. A dashed line marks an observation with no value; it is not a zero."
        points={points}
        width={640}
        height={220}
        valueFormatter={(value) => formatPaiseAsInr(value as Paise)}
        labelFormatter={(label) => formatCalendarDate(label)}
      />
      <div>
        <h3 className="mb-2 text-sm font-semibold text-ink-900">Observations</h3>
        <DataTable
          caption={`GMP observations table for ${ipoName}`}
          emptyMessage="No GMP observations recorded for this IPO."
          rows={observations}
          rowKey={(_obs, index) => `gmp-${index}`}
          columns={[
            {
              key: "observedAt",
              header: "Observed at",
              render: (obs) => <span className="whitespace-nowrap">{formatTimestamp(obs.observedAt)}</span>,
            },
            {
              key: "value",
              header: "GMP",
              align: "right",
              render: (obs) =>
                obs.gmp.status === "available" ? (
                  <span className="font-semibold">{formatPaiseAsInr(obs.gmp.value)}</span>
                ) : (
                  <span className="italic text-ink-600">Unavailable — {obs.gmp.reason}</span>
                ),
            },
          ]}
        />
      </div>
    </div>
  );
}
