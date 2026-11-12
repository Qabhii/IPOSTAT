import { test } from "@playwright/test";

/**
 * Review evidence, not an assertion suite: full-page screenshots of each
 * route at each project's viewport, saved under
 * docs/reviews/stage-1/screenshots/. Run with
 *   pnpm --filter web build:e2e && pnpm --filter web exec playwright test -c playwright.screenshots.config.ts
 */
const ROUTES = [
  { name: "home", path: "/" },
  { name: "explorer", path: "/ipos" },
  { name: "research", path: "/ipos/demo-mb-01" },
];

for (const route of ROUTES) {
  test(`screenshot ${route.name}`, async ({ page }, testInfo) => {
    await page.goto(route.path);
    await page.evaluate(() => document.fonts.ready);
    const file = `../../docs/reviews/stage-1/screenshots/${route.name}-${testInfo.project.name}.png`;
    await page.screenshot({ path: file, fullPage: true });
  });
}
