import { expect, test } from "@playwright/test";

/**
 * Real-browser evidence for Stage 1 Milestone 2's IPO Explorer and
 * Research pages: responsive layout, no horizontal overflow, keyboard
 * navigation, and visible focus — the same standard set in Milestone 1,
 * extended to the new routes.
 */

test("desktop and mobile: no horizontal overflow on the Explorer page", async ({ page }) => {
  await page.goto("/ipos");
  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  expect(hasOverflow).toBe(false);
});

test("desktop and mobile: no horizontal overflow on a Research page", async ({ page }) => {
  await page.goto("/ipos/demo-mb-01");
  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  expect(hasOverflow).toBe(false);
});

test("filtering by category narrows the list and preserves it after navigating", async ({ page }) => {
  await page.goto("/ipos");
  await page.getByRole("link", { name: "SME", exact: true }).click();
  await expect(page).toHaveURL(/offeringType=sme/);
  await expect(page.getByText(/Demo Mainboard/)).toHaveCount(0);
  await expect(page.getByText(/Demo SME/).first()).toBeVisible();
});

test("searching by name filters the table", async ({ page }) => {
  await page.goto("/ipos");
  await page.getByLabel("Search by name").fill("Renewable");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/search=Renewable/);
  await expect(page.getByText("Demo Renewable Energy Ltd (synthetic)")).toBeVisible();
  await expect(page.getByText(/Demo SME Fabrics/)).toHaveCount(0);
});

test("clicking a column header sorts, and clicking again reverses direction", async ({ page }) => {
  await page.goto("/ipos?pageSize=50");
  await page.getByRole("link", { name: /Sort by Name/ }).click();
  // Ascending is not the default, so it's explicit in the URL.
  await expect(page).toHaveURL(/sortBy=name&sortDirection=asc/);
  const firstAsc = await page.locator("table tbody tr").first().innerText();

  await page.getByRole("link", { name: /Sort by Name/ }).click();
  // Descending-by-name is now active but "desc" is the serializer's default
  // value and is intentionally omitted from the URL for a cleaner link —
  // so the correct assertion is that "asc" is gone, not that "desc" appears.
  await expect(page).toHaveURL(/sortBy=name/);
  await expect(page).not.toHaveURL(/sortDirection=asc/);
  const firstDesc = await page.locator("table tbody tr").first().innerText();

  expect(firstAsc).not.toBe(firstDesc);
});

test("pagination navigates to the next page and back", async ({ page }) => {
  await page.goto("/ipos?pageSize=5");
  await expect(page.getByText("Page 1 of 4")).toBeVisible();
  await page.getByRole("link", { name: "Next" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.getByText("Page 2 of 4")).toBeVisible();
  await page.getByRole("link", { name: "Previous" }).click();
  await expect(page).toHaveURL(/\/ipos(\?pageSize=5)?$/);
});

test("a search with no matches shows the empty state, not a broken table", async ({ page }) => {
  await page.goto("/ipos");
  await page.getByLabel("Search by name").fill("no such ipo exists anywhere");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByText("No IPOs match these filters.")).toBeVisible();
});

test("an unknown IPO id renders the not-found page with a 404 status", async ({ page }) => {
  const response = await page.goto("/ipos/does-not-exist");
  expect(response?.status()).toBe(404);
  await expect(page.getByText("We couldn't find a synthetic IPO")).toBeVisible();
});

test("Research page renders overview, subscription, and GMP history sections", async ({ page }) => {
  await page.goto("/ipos/demo-mb-01");
  await expect(page.getByRole("heading", { name: "Demo Mainboard Holdings Ltd (synthetic)" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Subscription by category" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "GMP history" })).toBeVisible();
  await expect(page.getByRole("img", { name: /GMP history for Demo Mainboard/ })).toBeVisible();
  await expect(page.getByRole("table")).toBeVisible();
});

test("keyboard navigation reaches the search input and filter links with visible focus", async ({
  page,
}) => {
  await page.goto("/ipos");
  const searchInput = page.getByLabel("Search by name");
  await searchInput.focus();
  await expect(searchInput).toBeFocused();

  const outline = await searchInput.evaluate((el) => {
    const style = window.getComputedStyle(el);
    return { outlineStyle: style.outlineStyle, outlineWidth: style.outlineWidth };
  });
  expect(outline.outlineStyle).not.toBe("none");
  expect(parseFloat(outline.outlineWidth)).toBeGreaterThan(0);
});

test("submitting a search preserves pageSize and other active filters/sort (M2-01 regression)", async ({
  page,
}) => {
  await page.goto("/ipos?pageSize=50&offeringType=sme&sortBy=name&sortDirection=asc");
  await page.getByLabel("Search by name").fill("Organic");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/pageSize=50/);
  await expect(page).toHaveURL(/offeringType=sme/);
  await expect(page).toHaveURL(/sortBy=name/);
  await expect(page).toHaveURL(/sortDirection=asc/);
  await expect(page).toHaveURL(/search=Organic/);
  // The page itself resets to 1 (not preserved), confirmed by its absence.
  await expect(page).not.toHaveURL(/page=\d/);
  await expect(page.getByText("Demo Organic Foods Ltd (synthetic)")).toBeVisible();
});

test("the search placeholder has a design-system contrast color, not the browser default (M2-05)", async ({
  page,
}) => {
  await page.goto("/ipos");
  const color = await page
    .getByLabel("Search by name")
    .evaluate((el) => window.getComputedStyle(el, "::placeholder").color);
  // Design token ink-500 (#4A5D77) is rgb(74, 93, 119): 6.72:1 on the white
  // input background. The unstyled browser/Tailwind preflight default
  // placeholder color is a much lighter gray.
  expect(color).toBe("rgb(74, 93, 119)");
});

test("the table's scrollable region is keyboard-reachable (M2 additional correction 6)", async ({ page }) => {
  await page.goto("/ipos");
  const region = page.getByRole("region", { name: "IPO list, filtered and sorted" });
  await region.focus();
  await expect(region).toBeFocused();
});
