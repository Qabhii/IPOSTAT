import { expect, test, type Page } from "@playwright/test";

/**
 * Premium redesign (A05) responsive and accessibility regression checks in
 * a real browser. Viewport is set explicitly per case, so these run once,
 * on the desktop project only.
 */
test.skip(({ isMobile }) => isMobile, "viewports are set explicitly; run once on the desktop project");

const ROUTES = ["/", "/ipos", "/ipos/filings", "/ipos/compare?a=ipo_aaaaaaaaaaaaaaaaaaaa&b=ipo_bbbbbbbbbbbbbbbbbbbb", "/ipos/ipo_aaaaaaaaaaaaaaaaaaaa"];
const WIDTHS = [320, 375, 393, 768, 1024, 1280, 1440];
const PHONE_WIDTHS = [320, 375, 393];

async function overflowAmount(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

for (const route of ROUTES) {
  for (const width of WIDTHS) {
    test(`no horizontal overflow on ${route} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(route);
      expect(await overflowAmount(page)).toBeLessThanOrEqual(1);
    });
  }
}

for (const route of ROUTES) {
  for (const width of PHONE_WIDTHS) {
    test(`touch targets on ${route} at ${width}px are at least 24×24 (WCAG 2.5.8)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(route);
      const tooSmall = await page.evaluate(() => {
        const targets = document.querySelectorAll<HTMLElement>(
          "a[href], button, input, [role='region'][tabindex='0']",
        );
        const out: string[] = [];
        for (const el of targets) {
          const style = getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          // Skip elements that aren't rendered or are visually hidden until focused (skip link).
          if (style.display === "none" || style.visibility === "hidden" || rect.width === 0 || rect.height === 0) continue;
          if (el.classList.contains("sr-only")) continue;
          if (rect.width < 24 || rect.height < 24) {
            out.push(`${el.tagName.toLowerCase()} "${(el.textContent ?? "").trim().slice(0, 40)}" ${Math.round(rect.width)}×${Math.round(rect.height)}`);
          }
        }
        return out;
      });
      expect(tooSmall).toEqual([]);
    });
  }
}

test("reduced-motion preference disables transitions", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const duration = await page
    .getByRole("link", { name: /Explore IPOs/ })
    .evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration));
  expect(duration).toBeLessThan(0.001);
});

test("phone: the header controls are keyboard-reachable in order with a visible focus ring", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto("/");
  const expected = [
    page.getByRole("link", { name: "Skip to main content" }),
    page.getByRole("link", { name: /IPO STAT/ }).first(),
    page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "IPO Explorer" }),
    page.getByRole("button", { name: /More/ }),
  ];
  for (const locator of expected) {
    await page.keyboard.press("Tab");
    await expect(locator).toBeFocused();
    const outline = await locator.evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(outline).not.toBe("none");
  }
});

test("hero CTAs show a visible focus ring when tabbed to", async ({ page }) => {
  await page.goto("/");
  const cta = page.getByRole("link", { name: /Explore IPOs/ });
  await cta.focus();
  await expect(cta).toBeFocused();
  const { style, width } = await cta.evaluate((el) => ({
    style: getComputedStyle(el).outlineStyle,
    width: parseFloat(getComputedStyle(el).outlineWidth),
  }));
  expect(style).not.toBe("none");
  expect(width).toBeGreaterThan(0);
});
