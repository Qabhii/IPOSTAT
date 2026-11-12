import { expect, test, type Page } from "@playwright/test";

/**
 * Real-Chromium regression checks for the Codex review of the premium
 * redesign at 2ca4fc6 (finding 1, MAJOR: dark chart contrast; finding 2,
 * MINOR: preview spacing at 320px). Colours and boxes are read from the
 * rendered page (getComputedStyle / getBoundingClientRect), not from source.
 * Viewports are explicit, so these run once, on the desktop project.
 */
test.skip(({ isMobile }) => isMobile, "viewports are set explicitly; run once on the desktop project");

/** WCAG 2.x contrast ratio between two computed `rgb(...)`/`rgba(...)` colours, run in the page. */
async function chartContrast(page: Page) {
  return page.evaluate(() => {
    const parse = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
    const lum = ([r, g, b]: number[]) => {
      const lin = (v: number) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * lin(r!) + 0.7152 * lin(g!) + 0.0722 * lin(b!);
    };
    /** Composites translucent backgrounds up the tree onto an opaque base. */
    const effectiveBackground = (el: Element): number[] => {
      const layers: number[][] = [];
      for (let node: Element | null = el; node; node = node.parentElement) {
        const c = parse(getComputedStyle(node).backgroundColor);
        const alpha = c.length === 4 ? c[3]! : 1;
        if (alpha > 0) {
          layers.push([c[0]!, c[1]!, c[2]!, alpha]);
          if (alpha >= 1) break;
        }
      }
      let out = [255, 255, 255];
      for (const [r, g, b, a] of layers.reverse()) {
        out = [r! * a! + out[0]! * (1 - a!), g! * a! + out[1]! * (1 - a!), b! * a! + out[2]! * (1 - a!)];
      }
      return out;
    };
    const ratio = (fg: number[], bg: number[]) => {
      const [hi, lo] = [lum(fg), lum(bg)].sort((x, y) => y - x);
      return (hi! + 0.05) / (lo! + 0.05);
    };
    const preview = document.querySelector("figure[aria-labelledby='research-preview-caption']");
    const gap = preview?.querySelector("svg line[stroke-dasharray]");
    if (!gap) return null;
    const svg = gap.closest("svg")!;
    return {
      stroke: getComputedStyle(gap).stroke,
      background: effectiveBackground(svg),
      ratio: ratio(parse(getComputedStyle(gap).stroke), effectiveBackground(svg)),
    };
  });
}

test("finding 1: the dark preview chart's missing-observation marker meets 3:1 (WCAG 1.4.11)", async ({ page }) => {
  await page.goto("/");
  const result = await chartContrast(page);
  expect(result, "the demo IPO has an unavailable GMP observation, so a gap marker must render").not.toBeNull();
  expect(result!.ratio).toBeGreaterThanOrEqual(3);
});

const PREVIEW_WIDTHS = [320, 375, 393, 768, 1024, 1440];

for (const width of PREVIEW_WIDTHS) {
  test(`finding 2: preview issue facts stay inside their card with clear spacing at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    ).toBeLessThanOrEqual(1);

    const issues = await page.getByTestId("preview-issue-facts").evaluate((card) => {
      const style = getComputedStyle(card);
      const box = card.getBoundingClientRect();
      // The content box: inside border and padding.
      const left = box.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft);
      const right = box.right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight);
      const out: string[] = [];
      if (card.scrollWidth > card.clientWidth + 1) out.push(`card scrolls: ${card.scrollWidth} > ${card.clientWidth}`);
      // Every text-bearing leaf (labels and values) must sit within the content box.
      for (const el of card.querySelectorAll<HTMLElement>("span")) {
        if (el.children.length > 0) continue;
        // The glyphs' box (a Range), not the element's: flex/grid stretch a span to its cell.
        const range = document.createRange();
        range.selectNodeContents(el);
        const r = range.getBoundingClientRect();
        if (r.width === 0) continue;
        if (r.right > right + 0.5 || r.left < left - 0.5) {
          out.push(`"${el.textContent}" [${r.left.toFixed(1)}, ${r.right.toFixed(1)}] outside [${left.toFixed(1)}, ${right.toFixed(1)}]`);
        }
      }
      // No two facts may overlap or touch (at least an 8px gap where they share a row).
      // Measured from the rendered text, not the grid cell, since text can spill out of its cell.
      const facts = [...card.children].map((child) => {
        const rects = [...child.querySelectorAll("span")]
          .map((s) => {
            const range = document.createRange();
            range.selectNodeContents(s);
            return range.getBoundingClientRect();
          })
          .filter((r) => r.width > 0);
        return {
          left: Math.min(...rects.map((r) => r.left)),
          right: Math.max(...rects.map((r) => r.right)),
          top: Math.min(...rects.map((r) => r.top)),
          bottom: Math.max(...rects.map((r) => r.bottom)),
        };
      });
      for (let i = 0; i < facts.length; i++) {
        for (let j = i + 1; j < facts.length; j++) {
          const a = facts[i]!;
          const b = facts[j]!;
          const sameRow = a.top < b.bottom && b.top < a.bottom;
          const horizontalGap = Math.max(b.left - a.right, a.left - b.right);
          if (sameRow && horizontalGap < 8) out.push(`facts ${i} and ${j} are ${horizontalGap.toFixed(1)}px apart`);
        }
      }
      // The padding itself is the minimum breathing room to the card edge.
      const minGap = Math.min(parseFloat(style.paddingLeft), parseFloat(style.paddingRight));
      if (minGap < 12) out.push(`padding ${minGap}px < 12px`);
      return out;
    });
    expect(issues).toEqual([]);
  });
}
