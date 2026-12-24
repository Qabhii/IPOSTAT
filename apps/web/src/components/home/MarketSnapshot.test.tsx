import { render, screen, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ResearchClient } from "@/lib/research/client";
import { fixtureCatalogue, fixtureFilings, fixtureIpo, fixtureSummary, stubClient } from "@/test-support/researchFixtures";

let client: ResearchClient & { requests: unknown[] };
vi.mock("@/lib/research/client", () => ({ researchClient: () => client }));
const { MarketSnapshot } = await import("./MarketSnapshot");

const CARDS = ["Latest official filings", "Upcoming IPOs", "Subscription snapshot"];

beforeEach(() => {
  client = stubClient({});
});

describe("MarketSnapshot", () => {
  it("keeps all three cards, each with a short in-card state and no figures, without data", async () => {
    client = stubClient({ catalogue: "provider-not-configured", filings: "provider-not-configured" });
    const { container } = render(await MarketSnapshot());
    for (const title of CARDS) {
      const card = screen.getByRole("heading", { name: title }).closest("section")!;
      expect(within(card).getByRole("status")).toHaveTextContent("Live data not connected yet.");
    }
    expect(container.textContent).not.toMatch(/₹\d|\d×/);
  });

  it("fills the cards from research records", async () => {
    client = stubClient({
      filings: fixtureFilings(),
      catalogue: fixtureCatalogue([
        fixtureIpo(),
        fixtureIpo({ id: "ipo_bbbbbbbbbbbbbbbbbbbb", name: "Fixture Bravo Test Ltd" }),
      ]),
    });
    render(await MarketSnapshot());
    const filings = screen.getByRole("heading", { name: "Latest official filings" }).closest("section")!;
    expect(filings).toHaveTextContent("Red herring prospectus");
    expect(within(filings).getByRole("link", { name: /Open Fixture Alpha Test Ltd - RHP/ })).toHaveAttribute("href", expect.stringContaining("https://www.sebi.gov.in/"));
    const subs = screen.getByRole("heading", { name: "Subscription snapshot" }).closest("section")!;
    expect(within(subs).getAllByText("1.5×").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("link", { name: /Offer documents filed with SEBI/ }).length).toBeGreaterThan(0);
  });

  it("shows lifecycle counts with their coverage window, never as market-wide totals", async () => {
    client = stubClient({ catalogue: fixtureCatalogue(), summary: fixtureSummary() });
    render(await MarketSnapshot());
    for (const label of ["Upcoming", "Open", "Closed", "Listed"]) expect(screen.getByText(label, { selector: "dt" })).toBeInTheDocument();
    expect(screen.getByText(/they are not\s+market-wide totals/)).toBeInTheDocument();
  });

  it("has no detectable accessibility violations", async () => {
    client = stubClient({ catalogue: fixtureCatalogue(), filings: fixtureFilings() });
    const { container } = render(await MarketSnapshot());
    expect(await axe(container)).toHaveNoViolations();
  });
});
