import { useId } from "react";
import { EmptyState } from "./DataStates";

export interface TrendChartPoint {
  label: string;
  /** `null` means genuinely unavailable — never plotted as zero, breaks the line instead. */
  value: number | null;
}

export interface TrendChartProps {
  title: string;
  description: string;
  points: TrendChartPoint[];
  width?: number;
  height?: number;
  valueFormatter?: (value: number) => string;
}

/**
 * A reusable, dependency-free SVG line chart. Unavailable points create a
 * gap in the line rather than being plotted at 0, per the project's "never
 * imply a missing observation is zero" rule. Carries an accessible
 * `<title>`/`<desc>` and `role="img"`; the caller is expected to also
 * render a textual observations table alongside this chart (not a
 * replacement for one).
 */
export function TrendChart({
  title,
  description,
  points,
  width = 480,
  height = 160,
  valueFormatter = (value) => String(value),
}: TrendChartProps) {
  const titleId = useId();
  const descId = useId();

  // A non-finite value (NaN/Infinity, which shouldn't occur with valid
  // input but is defended against rather than trusted) is treated exactly
  // like `null` — a gap, not a plotted point — so it can never corrupt the
  // min/max scale or produce an invalid coordinate.
  const isPlottable = (point: TrendChartPoint): point is { label: string; value: number } =>
    point.value !== null && Number.isFinite(point.value);

  const available = points.filter(isPlottable);

  if (available.length === 0) {
    return <EmptyState message="No synthetic data points are available to chart yet." />;
  }

  const padding = 24;
  const minValue = Math.min(...available.map((p) => p.value));
  const maxValue = Math.max(...available.map((p) => p.value));
  const valueRange = maxValue - minValue || 1;

  const xFor = (index: number) =>
    points.length <= 1 ? width / 2 : padding + (index / (points.length - 1)) * (width - padding * 2);
  const yFor = (value: number) =>
    height - padding - ((value - minValue) / valueRange) * (height - padding * 2);

  // Break the polyline into separate segments wherever a value is
  // unavailable or non-finite.
  const segments: { x: number; y: number }[][] = [];
  let current: { x: number; y: number }[] = [];
  points.forEach((point, index) => {
    if (!isPlottable(point)) {
      if (current.length > 0) segments.push(current);
      current = [];
      return;
    }
    current.push({ x: xFor(index), y: yFor(point.value) });
  });
  if (current.length > 0) segments.push(current);

  return (
    <svg
      role="img"
      aria-labelledby={titleId}
      aria-describedby={descId}
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      className="max-w-full"
    >
      <title id={titleId}>{title}</title>
      <desc id={descId}>{description}</desc>
      <line
        x1={padding}
        y1={height - padding}
        x2={width - padding}
        y2={height - padding}
        stroke="#e2e8f0"
        strokeWidth={1}
      />
      {segments.map((segment, segmentIndex) => (
        <polyline
          key={segmentIndex}
          points={segment.map((p) => `${p.x},${p.y}`).join(" ")}
          fill="none"
          stroke="#1d4ed8"
          strokeWidth={2}
        />
      ))}
      {points.map((point, index) =>
        !isPlottable(point) ? null : (
          <circle key={index} cx={xFor(index)} cy={yFor(point.value)} r={3} fill="#1d4ed8">
            <title>{`${point.label}: ${valueFormatter(point.value)}`}</title>
          </circle>
        ),
      )}
    </svg>
  );
}
