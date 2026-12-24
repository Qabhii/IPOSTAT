import { render, screen, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ResearchClient } from "@/lib/research/client";
import { fixtureCatalogue, fixtureIpo, stubClient } from "@/test-support/researchFixtures";

/**
 * The Explorer is an async Server Component; it is called directly and the
 * resolved JSX rendered. The research client is replaced with a stub, so
 * these tests exercise rendering of each data state, not the network.
 */
let client: ResearchClient & { requests: unknown[] };
vi.mock("@/lib/research/client", () => ({ researchClient: () => client }));

const { default: IpoExplorerPage } = await import("./page");

async function renderExplorer(raw: Record<string, string | string[] | undefined> = {}) {
  return render(await IpoExplorerPage({ searchParams: Promise.resolve(raw) }));
}

beforeEach(() => {
  client = stubClient({});
});

describe("IpoExplorerPage without data", () => {
  it.each([
    ["not-connected", "Live IPO data is not connected yet. No figures are shown."],
    ["provider-not-configured", "Live IPO data is not connected yet. No figures are shown."],
    ["unavailable", "Live IPO data is temporarily unavailable. Please try again shortly."],
    ["invalid-response", "IPO data could not be verified, so none is shown."],
  ] as const)("%s: keeps the Explorer layout with an honest state in the results area and no figures", async (failure, message) => {
    client = stubClient({ catalogue: failure });
    const { container } = await renderExplorer();
    const results = screen.getByRole("heading", { name: "IPOs" }).closest("section")!;
    // Desktop table area and phone card list each carry the state (CSS shows one).
    for (const status of within(results).getAllByRole("status")) expect(status).toHaveTextContent(message);
    expect(screen.getByLabelText("Search by name")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(container.textContent).not.toMatch(/₹\d/);
    expect(container.textContent).not.toMatch(/Demo [A-Z]|\(synthetic\)/);
  });
});

describe("IpoExplorerPage with research data", () => {
  it("renders records with exact and missing values", async () => {
    client = stubClient({
      catalogue: fixtureCatalogue([
        fixtureIpo(),
        fixtureIpo({
          id: "ipo_bbbbbbbbbbbbbbbbbbbb",
          name: "Fixture Beta Test Ltd",
          board: "sme",
          status: "upcoming",
          datesAnnounced: false,
          openDate: null,
          closeDate: null,
          priceBand: null,
          lotSize: null,
          issueSizeCrore: null,
          listingDate: null,
        }),
      ]),
    });
    await renderExplorer();
    const table = screen.getByRole("table");
    const alpha = within(table).getByRole("link", { name: "Fixture Alpha Test Ltd" });
    expect(alpha).toHaveAttribute("href", "/ipos/ipo_aaaaaaaaaaaaaaaaaaaa");
    const alphaRow = alpha.closest("tr")!;
    expect(alphaRow).toHaveTextContent("₹140 – ₹148");
    expect(alphaRow).toHaveTextContent("101 shares");
    expect(alphaRow).toHaveTextContent("₹708.02 Cr");
    expect(alphaRow).toHaveTextContent("27 Nov 2026 (expected)");
    expect(within(alphaRow).getByText("Not fixed yet")).toBeInTheDocument();
    const betaRow = within(table).getByRole("link", { name: "Fixture Beta Test Ltd" }).closest("tr")!;
    // Missing terms are marked, not zeroed.
    expect(within(betaRow).getAllByText("Not available").length).toBeGreaterThanOrEqual(3);
    expect(betaRow).not.toHaveTextContent("₹0");
  });

  it("shows the official source, when it was last checked and what a dash means", async () => {
    client = stubClient({ catalogue: fixtureCatalogue() });
    await renderExplorer();
    expect(screen.getAllByRole("link", { name: /Offer documents filed with SEBI/ })[0]).toHaveAttribute("href", "https://www.sebi.gov.in/filings/public-issues.html");
    expect(screen.getByText(/Last checked 23 Nov 2026, 14:00 IST/)).toBeInTheDocument();
    expect(screen.getAllByText(/A dash \(—\) means the figure is not in the official documents/).length).toBeGreaterThan(0);
  });

  it("flags records whose source has not been checked recently", async () => {
    client = stubClient({ catalogue: fixtureCatalogue([fixtureIpo()], { ...fixtureCatalogue().source, stale: true }) });
    await renderExplorer();
    expect(screen.getByText(/may be out of date/)).toBeInTheDocument();
  });

  it("passes validated filters to the research API (Upcoming maps to upcoming)", async () => {
    client = stubClient({ catalogue: fixtureCatalogue() });
    await renderExplorer({ offeringType: "sme", status: "draft", search: "  beta  ", sortBy: "name", sortDirection: "asc", page: "2", pageSize: "500" });
    expect(client.requests[0]).toEqual({
      board: "sme",
      status: "upcoming",
      search: "beta",
      sort: "name",
      dir: "asc",
      page: 2,
      pageSize: 50,
    });
  });

  it("shows the empty state when nothing matches", async () => {
    client = stubClient({ catalogue: fixtureCatalogue([]) });
    await renderExplorer({ search: "nothing" });
    expect(screen.getAllByText("No IPOs match these filters.").length).toBeGreaterThan(0);
  });

  it("carries no grey market figures or third-party widget", async () => {
    client = stubClient({ catalogue: fixtureCatalogue() });
    const { container } = await renderExplorer();
    expect(container.textContent).not.toMatch(/GMP|grey market/i);
    expect(container.querySelector("iframe, script")).toBeNull();
  });

  it("has no detectable accessibility violations", async () => {
    client = stubClient({ catalogue: fixtureCatalogue() });
    const { container } = await renderExplorer();
    expect(await axe(container, { iframes: false })).toHaveNoViolations();
  });
});
