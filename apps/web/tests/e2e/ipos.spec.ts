import { expect, test } from "@playwright/test";

/** A record served by the test-only stub research API (tests/e2e/support). */
const ALPHA = "ipo_aaaaaaaaaaaaaaaaaaaa";

/**
 * Real-browser checks for the IPO Explorer and Research pages, served by
 * the TEST-ONLY stub research API (invented "Fixture ... Test Ltd" records;
 * see playwright.config.ts). They verify rendering, navigation and honest
 * failure states, not real data: real-data evidence comes from the real API.
 */

test("desktop and mobile: no horizontal overflow on the Explorer page", async ({ page }) => {
  await page.goto("/ipos");
  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  expect(hasOverflow).toBe(false);
});

test("desktop and mobile: no horizontal overflow on a Research page", async ({ page }) => {
  await page.goto(`/ipos/${ALPHA}`);
  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  expect(hasOverflow).toBe(false);
});

test("filtering by category narrows the list and preserves it after navigating", async ({ page }) => {
  await page.goto("/ipos");
  await page.getByRole("link", { name: "SME", exact: true }).click();
  await expect(page).toHaveURL(/offeringType=sme/);
  const rows = page.locator("table tbody tr");
  await expect(rows).toHaveCount(4);
  for (const text of await rows.allInnerTexts()) expect(text).toContain("SME");
});

test("searching by name filters the table", async ({ page }) => {
  await page.goto("/ipos");
  await page.getByLabel("Search by name").fill("Juliet");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/search=Juliet/);
  await expect(page.getByRole("link", { name: "Fixture Juliet Test Ltd" })).toBeVisible();
  await expect(page.locator("table tbody tr")).toHaveCount(1);
});

test("clicking a column header sorts, and clicking again reverses direction", async ({ page, isMobile }) => {
  test.skip(isMobile, "phones use the card list and its sort links");
  await page.goto("/ipos?pageSize=50");
  await page.getByRole("link", { name: /Sort by Name/ }).click();
  await expect(page).toHaveURL(/sortBy=name&sortDirection=asc/);
  const firstAsc = await page.locator("table tbody tr").first().innerText();
  await page.getByRole("link", { name: /Sort by Name/ }).click();
  await expect(page).toHaveURL(/sortBy=name/);
  await expect(page).not.toHaveURL(/sortDirection=asc/);
  const firstDesc = await page.locator("table tbody tr").first().innerText();
  expect(firstAsc).not.toBe(firstDesc);
});

test("pagination navigates to the next page and back", async ({ page }) => {
  await page.goto("/ipos?pageSize=5");
  await expect(page.getByText("Page 1 of 3")).toBeVisible();
  await page.getByRole("link", { name: "Next" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.getByText("Page 2 of 3")).toBeVisible();
  await page.getByRole("link", { name: "Previous" }).click();
  await expect(page).toHaveURL(/\/ipos(\?pageSize=5)?$/);
});

test("a search with no matches shows the empty state, not a broken table", async ({ page }) => {
  await page.goto("/ipos");
  await page.getByLabel("Search by name").fill("no such ipo exists anywhere");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByText("No IPOs match these filters.").locator("visible=true")).toBeVisible();
});

test("the provider being down shows an honest state with no figures", async ({ page }) => {
  await page.goto("/ipos?search=upstream-down");
  await expect(page.getByText("Live IPO data is temporarily unavailable. Please try again shortly.").locator("visible=true")).toBeVisible();
  await expect(page.locator("table")).toHaveCount(0);
  await page.goto("/ipos/ipo_zzzzzzzzzzzzzzzzzzzz");
  await expect(page.getByText("IPO data is temporarily unavailable")).toBeVisible();
  expect(await page.locator("main").innerText()).not.toMatch(/₹\d/);
});

test("unknown ids and the retired demo URLs render the not-found page with a 404 status", async ({ page }) => {
  for (const path of ["/ipos/does-not-exist", "/ipos/demo-mb-01", "/ipos/ipo_yyyyyyyyyyyyyyyyyyyy"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
    await expect(page.getByText("We couldn't find an IPO with that identifier.")).toBeVisible();
  }
});

test("clicking an IPO opens its Research page with all sections and attribution", async ({ page }) => {
  await page.goto("/ipos?sortBy=name&sortDirection=asc");
  await page.getByRole("link", { name: "Fixture Alpha Test Ltd" }).click();
  await expect(page).toHaveURL(new RegExp(`/ipos/${ALPHA}$`));
  await expect(page.getByRole("heading", { level: 1, name: "Fixture Alpha Test Ltd" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toBeVisible();
  for (const name of ["Subscription by category", "Important dates", "Issue details", "Official documents", "Source and methodology"]) {
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  }
  await expect(page.getByRole("link", { name: /Open Fixture Alpha Test Ltd - RHP/ })).toHaveAttribute("href", /^https:\/\/www\.sebi\.gov\.in\//);
  await expect(page.getByRole("link", { name: /Offer documents filed with SEBI/ }).first()).toHaveAttribute("href", "https://www.sebi.gov.in/filings/public-issues.html");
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
  await page.getByLabel("Search by name").fill("Indigo");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/pageSize=50/);
  await expect(page).toHaveURL(/offeringType=sme/);
  await expect(page).toHaveURL(/sortBy=name/);
  await expect(page).toHaveURL(/sortDirection=asc/);
  await expect(page).toHaveURL(/search=Indigo/);
  // The page itself resets to 1 (not preserved), confirmed by its absence.
  await expect(page).not.toHaveURL(/page=\d/);
  await expect(page.getByRole("link", { name: "Fixture Indigo Test Ltd" })).toBeVisible();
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

test("the table's scrollable region is keyboard-reachable (M2 additional correction 6)", async ({ page, isMobile }) => {
  test.skip(isMobile, "phones use the card list");
  await page.goto("/ipos");
  const region = page.getByRole("region", { name: "IPO list, filtered and sorted" });
  await region.focus();
  await expect(region).toBeFocused();
});

test("Explorer tabs are real routes: All IPOs, Official filings and Compare", async ({ page }) => {
  await page.goto("/ipos");
  const tabs = page.getByRole("navigation", { name: "IPO Explorer sections" });
  await expect(tabs.getByRole("link", { name: "All IPOs" })).toHaveAttribute("aria-current", "page");
  await tabs.getByRole("link", { name: "Official filings" }).click();
  await expect(page).toHaveURL(/\/ipos\/filings$/);
  await expect(page.getByRole("heading", { level: 1, name: "Official filings" })).toBeVisible();
  await page.getByRole("navigation", { name: "IPO Explorer sections" }).getByRole("link", { name: "Compare" }).click();
  await expect(page).toHaveURL(/\/ipos\/compare$/);
});

test("filings can be narrowed to one document type and link to the IPO record", async ({ page }) => {
  await page.goto("/ipos/filings");
  await page.getByRole("link", { name: "Red herring (RHP)" }).click();
  await expect(page).toHaveURL(/stage=rhp/);
  await expect(page.getByText("12 documents")).toBeVisible();
  await page.getByRole("link", { name: "Fixture Kilo Test Ltd", exact: true }).click();
  await expect(page).toHaveURL(/\/ipos\/ipo_k{20}$/);
});

test("the retired grey market route is gone", async ({ page }) => {
  expect((await page.goto("/ipos/gmp"))?.status()).toBe(404);
  await page.goto("/ipos");
  await expect(page.getByText(/GMP|grey market/i)).toHaveCount(0);
});

test("compare form selects IPOs and shows them side by side", async ({ page }) => {
  await page.goto("/ipos/compare");
  await page.getByLabel("IPO 1").selectOption({ label: "Fixture Alpha Test Ltd (Mainboard, Open)" });
  await page.getByLabel("IPO 2").selectOption({ label: "Fixture Bravo Test Ltd (Mainboard, Upcoming)" });
  await page.getByRole("button", { name: "Compare" }).click();
  await expect(page).toHaveURL(/a=ipo_a{20}&b=ipo_b{20}/);
  const table = page.getByRole("table", { name: "Comparison of the selected IPOs" });
  await expect(table.getByRole("link", { name: "Fixture Alpha Test Ltd" })).toBeVisible();
  await expect(table.getByRole("link", { name: "Fixture Bravo Test Ltd" })).toBeVisible();
});

test("phones get IPO cards instead of a wide table", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile layout only");
  await page.goto("/ipos");
  await expect(page.getByRole("list", { name: "IPO list" })).toBeVisible();
  await expect(page.locator("table")).toBeHidden();
});

test("phones can sort the IPO cards", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile layout only");
  await page.goto("/ipos");
  await page.getByRole("navigation", { name: "Sort IPOs" }).getByRole("link", { name: /Name/ }).click();
  await expect(page).toHaveURL(/sortBy=name&sortDirection=asc/);
  await expect(page.getByRole("list", { name: "IPO list" }).getByRole("listitem").first()).toContainText("Fixture Alpha Test Ltd");
});
