import { expect, test, type Page } from "@playwright/test";

/**
 * Website-wide content audit (owner instruction, 2026-11-23): no user-facing
 * page may show demo, synthetic, mock, prototype, sample, fixture, fake,
 * placeholder or "coming soon" wording, or render IPO STAT figures in an
 * unavailable state. Planned features stay discoverable as honest disabled
 * items labelled "Planned" (owner feedback on 175c9e2); this guard checks
 * wording only and must never require removing them.
 *
 * Scans what the browser actually renders: visible text, the document
 * title, meta/Open Graph tags, and accessibility-relevant attributes
 * (aria-label, title, alt, placeholder), across every route and data state.
 *
 * Exclusion: the invented record names served by the TEST-ONLY stub API
 * ("Fixture <Word> Test Ltd") are injected test data, not product copy, so
 * they are removed before scanning. Real deployments never contain them.
 */
const PROHIBITED = /\b(demo|synthetic|mock(ed)?|prototype|samples?|fixtures?|fake|placeholder|coming soon)\b/i;
const STUB_RECORD_NAME = /Fixture [A-Z][a-z]+ Test Ltd/g;

async function renderedCopy(page: Page): Promise<string> {
  return page.evaluate(() => {
    const parts: string[] = [document.title];
    for (const meta of document.querySelectorAll("meta[name], meta[property]")) {
      parts.push(meta.getAttribute("content") ?? "");
    }
    parts.push(document.body.innerText);
    for (const el of document.querySelectorAll("[aria-label], [title], [alt], [placeholder]")) {
      for (const attr of ["aria-label", "title", "alt", "placeholder"]) {
        const value = el.getAttribute(attr);
        if (value) parts.push(value);
      }
    }
    // Visually hidden (sr-only) text is in the accessibility tree too.
    for (const el of document.querySelectorAll(".sr-only")) parts.push(el.textContent ?? "");
    return parts.join("\n");
  });
}

const PAGES: Array<{ name: string; path: string; status?: number; noFigures?: boolean }> = [
  { name: "home", path: "/" },
  { name: "explorer", path: "/ipos" },
  { name: "explorer filtered", path: "/ipos?offeringType=sme&status=open" },
  { name: "explorer search results", path: "/ipos?search=Juliet" },
  { name: "explorer empty results", path: "/ipos?search=no-such-company" },
  { name: "explorer page 2", path: "/ipos?pageSize=5&page=2" },
  { name: "explorer provider unavailable", path: "/ipos?search=upstream-down", noFigures: true },
  { name: "explorer provider not configured", path: "/ipos?search=provider-unconfigured", noFigures: true },
  { name: "explorer API error", path: "/ipos?search=api-error", noFigures: true },
  { name: "filings tab", path: "/ipos/filings" },
  { name: "filings tab, drafts", path: "/ipos/filings?stage=draft" },
  { name: "compare empty", path: "/ipos/compare" },
  { name: "compare two", path: "/ipos/compare?a=ipo_aaaaaaaaaaaaaaaaaaaa&b=ipo_bbbbbbbbbbbbbbbbbbbb" },
  { name: "IPO detail", path: "/ipos/ipo_aaaaaaaaaaaaaaaaaaaa" },
  { name: "IPO detail provider unavailable", path: "/ipos/ipo_zzzzzzzzzzzzzzzzzzzz", noFigures: true },
  { name: "IPO detail not found", path: "/ipos/ipo_yyyyyyyyyyyyyyyyyyyy", status: 404, noFigures: true },
  { name: "retired demo URL", path: "/ipos/demo-mb-01", status: 404, noFigures: true },
  { name: "unknown route", path: "/no-such-page", status: 404, noFigures: true },
];

for (const p of PAGES) {
  test(`no demo/prototype wording or unavailable-state figures: ${p.name}`, async ({ page }) => {
    const response = await page.goto(p.path);
    expect(response?.status()).toBe(p.status ?? 200);
    const copy = (await renderedCopy(page)).replace(STUB_RECORD_NAME, "");
    const match = PROHIBITED.exec(copy);
    expect(match?.[0], match ? `found "${match[0]}" near: ${copy.slice(Math.max(0, match.index - 60), match.index + 60)}` : "").toBeUndefined();
    await expect(page).toHaveTitle(/IPO STAT/);
    if (p.noFigures) expect(await page.locator("main").innerText()).not.toMatch(/₹\s?\d|\d×/);
  });
}

test("the official source is named on data pages, with no grey market figures", async ({ page }) => {
  for (const path of ["/", "/ipos", "/ipos/ipo_aaaaaaaaaaaaaaaaaaaa"]) {
    await page.goto(path);
    await expect(page.getByText(/GMP|grey market/i)).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Offer documents filed with SEBI/ }).locator("visible=true").first()).toBeVisible();
  }
});

test("planned features stay discoverable as disabled, labelled items", async ({ page, isMobile }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Primary" });
  if (isMobile) await nav.getByRole("button", { name: /More/ }).click();
  for (const label of ["Research", "Screeners", "Watchlist", "Dashboard", "Sign in"]) {
    const item = nav.getByText(label, { exact: true });
    await expect(item).toBeVisible();
    await expect(nav.getByRole("link", { name: label })).toHaveCount(0);
  }
  await expect(nav.getByText("Planned", { exact: true }).first()).toBeVisible();
  for (const title of ["Advanced Screeners", "Research Insights"]) {
    const card = page.getByRole("heading", { name: title }).locator("xpath=ancestor::li");
    await expect(card.getByText("Planned", { exact: true })).toBeVisible();
    await expect(card.getByRole("link")).toHaveCount(0);
  }
});
