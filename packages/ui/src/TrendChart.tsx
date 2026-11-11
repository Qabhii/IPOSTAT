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
  /** Formats the first/last x-axis labels (e.g. shorten an ISO timestamp to a date). */
  labelFormatter?: (label: string) => string;
  /** `dark` for use on navy (ink) surfaces, `light` for paper/white surfaces. */
  tone?: "light" | "dark";
}

const TONES = {
  light: {
    line: "text-brand-700",
    grid: "text-ink-200",
    label: "text-ink-600",
    gap: "text-ink-400",
  },
  dark: {
    line: "text-brand-400",
    grid: "text-ink-700",
    label: "text-ink-300",
    gap: "text-ink-500",
  },
} as const;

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
  labelFormatter = (label) => label,
  tone = "light",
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

  const colors = TONES[tone];
  // Room on the left for value labels and at the bottom for date labels.
  const padLeft = 56;
  const padRight = 16;
  const padTop = 14;
  const padBottom = 26;
  const plotBottom = height - padBottom;
  const minValue = Math.min(...available.map((p) => p.value));
  const maxValue = Math.max(...available.map((p) => p.value));
  const valueRange = maxValue - minValue || 1;

  const xFor = (index: number) =>
    points.length <= 1
      ? (padLeft + width - padRight) / 2
      : padLeft + (index / (points.length - 1)) * (width - padLeft - padRight);
  const yFor = (value: number) =>
    plotBottom - ((value - minValue) / valueRange) * (plotBottom - padTop);

  const firstLabel = points[0]?.label;
  const lastLabel = points[points.length - 1]?.label;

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

  // Only the max and min — both actually observed values — are labelled, so
  // `valueFormatter` never receives a derived number (e.g. a fractional
  // midpoint that a strict currency formatter would rightly reject).
  const gridLines: { value: number; labelled: boolean }[] =
    maxValue === minValue
      ? [{ value: maxValue, labelled: true }]
      : [
          { value: maxValue, labelled: true },
          { value: (maxValue + minValue) / 2, labelled: false },
          { value: minValue, labelled: true },
        ];

  return (
    <svg
      role="img"
      aria-labelledby={titleId}
      aria-describedby={descId}
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      className="h-auto w-full max-w-full"
    >
      <title id={titleId}>{title}</title>
      <desc id={descId}>{description}</desc>

      {/* Gridlines; the max and min carry value labels. */}
      {gridLines.map(({ value, labelled }, i) => (
        <g key={`grid-${i}`}>
          <line
            className={colors.grid}
            x1={padLeft}
            x2={width - padRight}
            y1={yFor(value)}
            y2={yFor(value)}
            stroke="currentColor"
            strokeWidth={1}
          />
          {labelled ? (
            <text
              className={colors.label}
              x={padLeft - 8}
              y={yFor(value)}
              dy="0.32em"
              textAnchor="end"
              fill="currentColor"
              fontSize={11}
            >
              {valueFormatter(value)}
            </text>
          ) : null}
        </g>
      ))}

      {/* A dashed marker where an observation is unavailable, so the gap
          reads as "no observation", never as a plotted zero. */}
      {points.map((point, index) =>
        isPlottable(point) ? null : (
          <line
            key={`gap-${index}`}
            className={colors.gap}
            x1={xFor(index)}
            x2={xFor(index)}
            y1={padTop}
            y2={plotBottom}
            stroke="currentColor"
            strokeWidth={1}
            strokeDasharray="3 3"
          >
            <title>{`${point.label}: unavailable`}</title>
          </line>
        ),
      )}

      {segments.map((segment, segmentIndex) => (
        <polyline
          key={segmentIndex}
          className={colors.line}
          points={segment.map((p) => `${p.x},${p.y}`).join(" ")}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ))}
      {points.map((point, index) =>
        !isPlottable(point) ? null : (
          <circle
            key={index}
            className={colors.line}
            cx={xFor(index)}
            cy={yFor(point.value)}
            r={3}
            fill="currentColor"
          >
            <title>{`${point.label}: ${valueFormatter(point.value)}`}</title>
          </circle>
        ),
      )}

      {firstLabel !== undefined ? (
        <text className={colors.label} x={xFor(0)} y={height - 6} fill="currentColor" fontSize={11}>
          {labelFormatter(firstLabel)}
        </text>
      ) : null}
      {lastLabel !== undefined && points.length > 1 ? (
        <text
          className={colors.label}
          x={xFor(points.length - 1)}
          y={height - 6}
          textAnchor="end"
          fill="currentColor"
          fontSize={11}
        >
          {labelFormatter(lastLabel)}
        </text>
      ) : null}
    </svg>
  );
}
