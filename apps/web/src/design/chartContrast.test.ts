import { describe, expect, it } from "vitest";
import { EMPTY_STATE_TONES, TREND_CHART_TONES } from "@ipo-stat/ui";
import tailwindConfig from "../../tailwind.config";

/**
 * Contrast regression for the shared chart and empty state (Codex redesign
 * review, finding 1). Resolves the exact classes the components render to
 * the design-token hex values in tailwind.config.ts, then applies the WCAG
 * 2.x relative-luminance formula. Nothing here is a hard-coded expectation
 * of a colour: change a token or a class and these re-measure.
 */
const palette = tailwindConfig.theme?.extend?.colors as Record<string, Record<string, string>>;

function tokenHex(className: string): string {
  if (className === "white") return "#FFFFFF";
  const match = /^(?:text-|bg-)?([a-z]+)-(\d+)$/.exec(className);
  const hex = match ? palette[match[1]!]?.[match[2]!] : undefined;
  if (!hex) throw new Error(`No design token for ${className}`);
  return hex;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const s = parseInt(hex.slice(i, i + 2), 16) / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(fg: string, bg: string): number {
  const [hi, lo] = [luminance(tokenHex(fg)), luminance(tokenHex(bg))].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

/** Surfaces each tone is used on in the app. */
const SURFACES = {
  light: ["white", "paper-50"],
  dark: ["ink-900", "ink-950"],
} as const;

const TEXT_MIN = 4.5; // WCAG 1.4.3, normal-size text
const GRAPHIC_MIN = 3; // WCAG 1.4.11, meaningful non-text graphics

describe("contrast helper", () => {
  it("reproduces known reference ratios", () => {
    expect(contrast("ink-500", "ink-900")).toBeCloseTo(2.55, 2); // Codex's measurement of the old dark gap marker
    expect(contrast("ink-600", "ink-900")).toBeCloseTo(1.79, 2); // Codex's measurement of the old dark empty text
  });
});

for (const tone of ["light", "dark"] as const) {
  describe(`TrendChart ${tone} tone`, () => {
    const colors = TREND_CHART_TONES[tone];
    for (const surface of SURFACES[tone]) {
      it(`missing-observation marker is at least 3:1 on ${surface}`, () => {
        expect(contrast(colors.gap, surface)).toBeGreaterThanOrEqual(GRAPHIC_MIN);
      });
      it(`data line and points are at least 3:1 on ${surface}`, () => {
        expect(contrast(colors.line, surface)).toBeGreaterThanOrEqual(GRAPHIC_MIN);
      });
      it(`axis label text is at least 4.5:1 on ${surface}`, () => {
        expect(contrast(colors.label, surface)).toBeGreaterThanOrEqual(TEXT_MIN);
      });
      it(`empty / all-unavailable message text is at least 4.5:1 on ${surface}`, () => {
        expect(contrast(EMPTY_STATE_TONES[tone], surface)).toBeGreaterThanOrEqual(TEXT_MIN);
      });
    }
  });
}
