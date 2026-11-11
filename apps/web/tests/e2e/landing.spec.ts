import { expect, test } from "@playwright/test";

/**
 * Real-browser evidence for Milestone 1 Final Corrections item 4:
 * responsive layout, no horizontal overflow, keyboard navigation, and
 * visible focus — none of which jsdom or a bare HTTP request can verify.
 */

test("desktop and mobile: no horizontal overflow on the landing page", async ({
  page,
}) => {
  await page.goto("/");
  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  expect(hasOverflow).toBe(false);
});

test("mobile: the upcoming-sections nav list is hidden and replaced by the compact notice", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "only meaningful on the mobile project");
  await page.goto("/");
  await expect(page.getByText("More sections coming soon.")).toBeVisible();
  await expect(page.getByText("Dashboard")).toBeHidden();
});

test("desktop: the upcoming-sections nav list is visible", async ({ page, isMobile }) => {
  test.skip(isMobile, "only meaningful on the desktop project");
  await page.goto("/");
  await expect(page.getByText("Dashboard")).toBeVisible();
  await expect(page.getByText("More sections coming soon.")).toBeHidden();
});

test("desktop and mobile: IPO Explorer is a real, always-visible nav link (Milestone 2)", async ({
  page,
}) => {
  await page.goto("/");
  const link = page.getByRole("link", { name: "IPO Explorer" });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("href", "/ipos");
});

test("keyboard navigation reaches the logo link and shows a visible focus outline", async ({
  page,
}) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const logoLink = page.getByRole("link", { name: /IPO STAT/ });
  await expect(logoLink).toBeFocused();

  const outline = await logoLink.evaluate((el) => {
    const style = window.getComputedStyle(el);
    return { outlineStyle: style.outlineStyle, outlineWidth: style.outlineWidth };
  });
  expect(outline.outlineStyle).not.toBe("none");
  expect(parseFloat(outline.outlineWidth)).toBeGreaterThan(0);
});

test("synthetic-data disclosure and preview cards render", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText(/No real IPO, price, subscription, or GMP data/)).toBeVisible();
  await expect(page.getByText("Demo Mainboard Holdings Ltd (synthetic)")).toBeVisible();
});
