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
    ["not-connected", "IPO data is not connected"],
    ["provider-not-configured", "No authorized data provider connected yet"],
    ["unavailable", "IPO data is temporarily unavailable"],
    ["invalid-response", "IPO data could not be verified"],
  ] as const)("%s: shows an honest state and no table or figures", async (failure, title) => {
    client = stubClient({ catalogue: failure });
    const { container } = await renderExplorer();
    expect(screen.getByText(title)).toBeInTheDocument();
    expect(screen.getByText(/never shows demo or substitute figures|no demo or substitute figures|Nothing is shown|not shown/)).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(container.textContent).not.toMatch(/₹\d/);
    // No demo company names or synthetic records.
    expect(container.textContent).not.toMatch(/Demo [A-Z]|\(synthetic\)/);
  });
});

describe("IpoExplorerPage with research data", () => {
  it("renders provider records with exact, signed and missing values", async () => {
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
          gmp: { premiumPaise: 0, percentage: "0", observedAt: null },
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
    expect(alphaRow).toHaveTextContent("-₹12.50 (-8.45%)");
    const betaRow = within(table).getByRole("link", { name: "Fixture Beta Test Ltd" }).closest("tr")!;
    // A zero premium is a real reading; missing terms are marked, not zeroed.
    expect(betaRow).toHaveTextContent("₹0 (0%)");
    expect(within(betaRow).getAllByText("Not announced").length).toBeGreaterThanOrEqual(3);
    expect(betaRow).not.toHaveTextContent("₹0 –");
  });

  it("shows provider attribution, last-updated time and the GMP disclaimer", async () => {
    client = stubClient({ catalogue: fixtureCatalogue() });
    await renderExplorer();
    expect(screen.getAllByRole("link", { name: /IPO Guru/ })[0]).toHaveAttribute("href", "https://www.ipoguru.in");
    expect(screen.getByText(/Last updated 23 Nov 2026, 14:00 IST/)).toBeInTheDocument();
    expect(screen.getAllByText(/does not predict or guarantee listing price or listing gains/).length).toBeGreaterThan(0);
  });

  it("flags stale data served while the provider is failing", async () => {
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
    expect(screen.getByText("No IPOs match these filters.")).toBeInTheDocument();
  });

  it("keeps the third-party widget section, gated off outside next dev", async () => {
    await renderExplorer();
    expect(screen.getByRole("heading", { name: "Live grey market premium" })).toBeInTheDocument();
    expect(screen.getByText(/turned off in this build/)).toBeInTheDocument();
  });

  it("has no detectable accessibility violations", async () => {
    client = stubClient({ catalogue: fixtureCatalogue() });
    const { container } = await renderExplorer();
    expect(await axe(container, { iframes: false })).toHaveNoViolations();
  });
});
