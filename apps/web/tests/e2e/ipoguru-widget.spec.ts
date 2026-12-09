import { expect, test } from "@playwright/test";

/**
 * A07 Priority 1 — the provider-hosted IPO Guru GMP widget on the Explorer.
 *
 * Default runs (gate off): no request may go to ipoguru.in.
 * Live runs (`IPOSTAT_E2E_LIVE_WIDGET=1 pnpm test:e2e`, local only): the
 * genuine provider frame must load and show the provider's own credit.
 *
 * DO NOT run the live check routinely. On 2026-11-23, after several
 * automated runs, IPO Guru's frame answered headless Chromium with
 * "Automated access to this site is not permitted". Run it only with owner
 * approval, rarely, and stop if the provider refuses automated access.
 */
const LIVE = process.env.IPOSTAT_E2E_LIVE_WIDGET === "1";

test.describe("IPO Guru GMP widget", () => {
  test("gate off: the optional widget is hidden and contacts no third party", async ({ page }) => {
    test.skip(LIVE, "default-gate check only");
    const thirdParty: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).hostname.endsWith("ipoguru.in")) thirdParty.push(request.url());
    });
    await page.goto("/ipos");
    await expect(page.getByRole("heading", { name: "Live grey market premium" })).toHaveCount(0);
    await expect(page.locator("iframe")).toHaveCount(0);
    expect(thirdParty).toEqual([]);
  });

  test("live: renders the genuine provider frame with its attribution", async ({ page }) => {
    test.skip(!LIVE, "set IPOSTAT_E2E_LIVE_WIDGET=1 for the live provider check");
    test.setTimeout(60_000);
    await page.goto("/ipos");
    const heading = page.getByRole("heading", { name: "Live grey market premium" });
    await heading.scrollIntoViewIfNeeded();

    const iframe = page.locator('iframe[title="IPO GMP today by IPO Guru"]');
    await expect(iframe).toHaveAttribute(
      "src",
      /^https:\/\/www\.ipoguru\.in\/widget\/gmp\?id=w[a-z0-9]+&type=all&rows=8&theme=light$/,
    );
    await expect(iframe).toHaveAttribute("sandbox", "allow-scripts allow-popups allow-popups-to-escape-sandbox");
    await iframe.scrollIntoViewIfNeeded();

    const frame = page.frameLocator('iframe[title="IPO GMP today by IPO Guru"]');
    // The credit is the provider's own markup inside its frame.
    await expect(frame.getByText("Data by")).toBeVisible({ timeout: 30_000 });
    await expect(frame.getByRole("link", { name: "IPO Guru" }).first()).toBeVisible();
    await expect(page.getByText(/Loading live GMP from IPO Guru/)).toHaveCount(0);

    // The provider's credit must not be cropped: once the provider reports its
    // height, the whole widget footer sits inside the visible frame.
    await expect(iframe).toHaveAttribute("scrolling", "no", { timeout: 15_000 });
    const frameBox = await iframe.boundingBox();
    const creditBox = await frame.locator("footer").last().boundingBox();
    expect(frameBox && creditBox).toBeTruthy();
    expect(creditBox!.y + creditBox!.height).toBeLessThanOrEqual(frameBox!.y + frameBox!.height + 1);
    // (Next.js keeps an empty role=alert route announcer, so match our text.)
    await expect(page.getByText(/widget is unavailable right now/)).toHaveCount(0);

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(hasOverflow).toBe(false);

    await page.locator("section", { has: heading }).screenshot({
      path: `test-results/a07-ipoguru-widget-${test.info().project.name.replace(/\s+/g, "-")}.png`,
    });
  });
});
