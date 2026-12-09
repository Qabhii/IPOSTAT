/**
 * Original line illustration of a generic high-rise tower above a stepped,
 * curved podium, drawn for IPO STAT (not traced from a photograph of any
 * real building). Purely decorative: aria-hidden, behind the hero text.
 *
 * Geometry: two visible faces of a tower in slight perspective. The front
 * face's top edge rises from (150,60) to (300,30); floors follow that slope.
 */
const FRONT_LEFT = 150;
const FRONT_RIGHT = 300;
const SIDE_LEFT = 80;
const FLOOR_STEP = 22;

function frontTop(x: number) {
  return 60 - ((x - FRONT_LEFT) / (FRONT_RIGHT - FRONT_LEFT)) * 30;
}

export function ArchitecturalIllustration({ className = "" }: { className?: string }) {
  const floors = Array.from({ length: 24 }, (_, i) => i + 1);
  const frontMullions = Array.from({ length: 10 }, (_, i) => FRONT_LEFT + (i + 1) * 13.6);
  const sideMullions = [97, 114, 131];

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 420 640"
      preserveAspectRatio="xMinYMax meet"
      className={className}
      fill="none"
    >
      {/* Spire */}
      <path d="M226 46V6" className="stroke-ink-500" strokeWidth={1.5} />

      {/* Side face (shaded) and front face */}
      <path d={`M${SIDE_LEFT} 96 L${FRONT_LEFT} 60 V560 H${SIDE_LEFT} Z`} className="fill-ink-900 stroke-ink-700" />
      <path
        d={`M${FRONT_LEFT} 60 L${FRONT_RIGHT} 30 V560 H${FRONT_LEFT} Z`}
        className="fill-ink-800 stroke-ink-500"
      />

      {/* Floor lines */}
      {floors.map((n) => (
        <g key={n} className="stroke-ink-600" strokeWidth={0.9}>
          <path d={`M${FRONT_LEFT} ${60 + n * FLOOR_STEP} L${FRONT_RIGHT} ${30 + n * FLOOR_STEP}`} />
          <path d={`M${SIDE_LEFT} ${96 + n * FLOOR_STEP} L${FRONT_LEFT} ${60 + n * FLOOR_STEP}`} className="stroke-ink-700" />
        </g>
      ))}

      {/* Vertical mullions */}
      {frontMullions.map((x) => (
        <path key={x} d={`M${x} ${frontTop(x)} V560`} className="stroke-ink-700" strokeWidth={0.75} />
      ))}
      {sideMullions.map((x) => (
        <path
          key={x}
          d={`M${x} ${96 - ((x - SIDE_LEFT) / (FRONT_LEFT - SIDE_LEFT)) * 36} V560`}
          className="stroke-ink-800"
          strokeWidth={0.75}
        />
      ))}

      {/* Curved, stepped podium */}
      <path d="M0 640 V585 Q210 520 420 585 V640 Z" className="fill-ink-900 stroke-ink-700" />
      <path d="M0 600 Q210 538 420 600" className="stroke-ink-600" strokeWidth={0.75} />
      <path d="M0 616 Q210 556 420 616" className="stroke-ink-700" strokeWidth={0.75} />
      {Array.from({ length: 13 }, (_, i) => 20 + i * 30).map((x) => (
        <path
          key={x}
          // Exact height of the podium's quadratic curve at x (its control
          // point sits at the horizontal midpoint, so x is linear in t).
          d={`M${x} ${585 - 130 * (x / 420) * (1 - x / 420)} V640`}
          className="stroke-ink-700"
          strokeWidth={0.75}
        />
      ))}
    </svg>
  );
}
