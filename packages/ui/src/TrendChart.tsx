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

/**
 * Colour classes per tone, exported so contrast can be regression-tested
 * against the design tokens. Intended surfaces: `light` on white/paper,
 * `dark` on ink-900/ink-950.
 *
 * `line` and `gap` are meaningful graphics (WCAG 1.4.11, at least 3:1);
 * `label` is text (1.4.3, at least 4.5:1). `grid` is decorative and
 * deliberately faint. The dark `gap` was ink-500 (2.55:1 on ink-900,
 * Codex redesign review, finding 1); ink-400 is 4.19:1 on ink-900 and
 * 4.52:1 on ink-950 while staying visually secondary to the data line.
 */
export const TREND_CHART_TONES = {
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
    gap: "text-ink-400",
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
    return <EmptyState tone={tone} message="No synthetic data points are available to chart yet." />;
  }

  const colors = TREND_CHART_TONES[tone];
  // Axis labels are HTML outside the SVG (see below), so the plot only
  // needs a small inset for the point markers.
  const padLeft = 8;
  const padRight = 8;
  const padTop = 8;
  const padBottom = 8;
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

  const pct = (value: number, total: number) => `${(value / total) * 100}%`;

  // Axis labels are HTML, positioned by percentage over the scaled SVG, so
  // they stay a fixed, readable size at any chart width (SVG <text> would
  // shrink to a few pixels on a phone or balloon on a wide screen). They
  // are aria-hidden: the SVG's title/description and the observations
  // table carry the accessible content.
  return (
    <div className={`grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 text-[11px] leading-none ${colors.label}`}>
      <div aria-hidden="true" className="relative min-w-[3rem]">
        {gridLines
          .filter((line) => line.labelled)
          .map(({ value }, i) => (
            <span
              key={`y-${i}`}
              data-axis-label="y"
              className="tabular absolute right-0 -translate-y-1/2 whitespace-nowrap"
              style={{ top: pct(yFor(value), height) }}
            >
              {valueFormatter(value)}
            </span>
          ))}
      </div>

      <svg
        role="img"
        aria-labelledby={titleId}
        aria-describedby={descId}
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        preserveAspectRatio="none"
        className="block h-auto w-full"
      >
        <title id={titleId}>{title}</title>
        <desc id={descId}>{description}</desc>

        {gridLines.map(({ value }, i) => (
          <line
            key={`grid-${i}`}
            className={colors.grid}
            x1={padLeft}
            x2={width - padRight}
            y1={yFor(value)}
            y2={yFor(value)}
            stroke="currentColor"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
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
              vectorEffect="non-scaling-stroke"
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
            vectorEffect="non-scaling-stroke"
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
      </svg>

      <div aria-hidden="true" />
      <div aria-hidden="true" className="relative mt-1.5 h-3">
        {firstLabel !== undefined ? (
          <span data-axis-label="x" className="absolute whitespace-nowrap" style={{ left: pct(xFor(0), width) }}>
            {labelFormatter(firstLabel)}
          </span>
        ) : null}
        {lastLabel !== undefined && points.length > 1 ? (
          <span
            data-axis-label="x"
            className="absolute whitespace-nowrap"
            style={{ right: pct(width - xFor(points.length - 1), width) }}
          >
            {labelFormatter(lastLabel)}
          </span>
        ) : null}
      </div>
    </div>
  );
}
