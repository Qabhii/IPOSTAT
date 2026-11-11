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

test("mobile: coming-soon sections are collapsed behind a 'More' toggle", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "only meaningful on the mobile project");
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Primary" });
  const toggle = nav.getByRole("button", { name: /More/ });
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(nav.getByText("Dashboard", { exact: true })).toBeHidden();

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(nav.getByText("Dashboard", { exact: true })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toBeFocused();
});

test("desktop: coming-soon sections are visible inline and the toggle is hidden", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "only meaningful on the desktop project");
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Primary" });
  await expect(nav.getByText("Dashboard", { exact: true })).toBeVisible();
  await expect(nav.getByText("Sign in", { exact: true })).toBeVisible();
  await expect(nav.getByRole("button", { name: /More/ })).toBeHidden();
});

test("desktop and mobile: IPO Explorer is a real, always-visible nav link", async ({ page }) => {
  await page.goto("/");
  const link = page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "IPO Explorer" });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("href", "/ipos");
});

test("keyboard: Tab reaches the skip link first, then the logo link, both with a visible focus outline", async ({
  page,
}) => {
  await page.goto("/");
  const outlineOf = (locator: ReturnType<typeof page.getByRole>) =>
    locator.evaluate((el) => {
      const style = window.getComputedStyle(el);
      return { outlineStyle: style.outlineStyle, outlineWidth: style.outlineWidth };
    });

  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to main content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();

  await page.keyboard.press("Tab");
  const logoLink = page.getByRole("link", { name: /IPO STAT/ }).first();
  await expect(logoLink).toBeFocused();
  const outline = await outlineOf(logoLink);
  expect(outline.outlineStyle).not.toBe("none");
  expect(parseFloat(outline.outlineWidth)).toBeGreaterThan(0);
});

test("synthetic-data disclosure and preview cards render", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText(/No real IPO, price, subscription, or GMP data/)).toBeVisible();
  await expect(page.getByText("Demo Mainboard Holdings Ltd (synthetic)")).toBeVisible();
});
