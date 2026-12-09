import { render, screen, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ResearchClient } from "@/lib/research/client";
import { fixtureCatalogue, fixtureIpo, fixtureSummary, stubClient } from "@/test-support/researchFixtures";

let client: ResearchClient & { requests: unknown[] };
vi.mock("@/lib/research/client", () => ({ researchClient: () => client }));
const { MarketSnapshot, rankLatestGmp } = await import("./MarketSnapshot");

const CARDS = ["Highest latest GMP", "Upcoming IPOs", "Subscription snapshot"];

beforeEach(() => {
  client = stubClient({});
});

describe("MarketSnapshot", () => {
  it("keeps all three cards, each with a short in-card state and no figures, without data", async () => {
    client = stubClient({ catalogue: "provider-not-configured" });
    const { container } = render(await MarketSnapshot());
    for (const title of CARDS) {
      const card = screen.getByRole("heading", { name: title }).closest("section")!;
      expect(within(card).getByRole("status")).toHaveTextContent("Live data not connected yet.");
    }
    expect(container.textContent).not.toMatch(/₹\d|\d×/);
  });

  it("fills the cards from research records", async () => {
    client = stubClient({
      catalogue: fixtureCatalogue([
        fixtureIpo(),
        fixtureIpo({ id: "ipo_bbbbbbbbbbbbbbbbbbbb", name: "Fixture Bravo Test Ltd", gmp: { premiumPaise: 900, percentage: "6.1", observedAt: null } }),
      ]),
    });
    render(await MarketSnapshot());
    const gmp = screen.getByRole("heading", { name: "Highest latest GMP" }).closest("section")!;
    const rows = within(gmp).getAllByRole("row").slice(1);
    expect(rows[0]).toHaveTextContent("Fixture Bravo Test Ltd");
    expect(rows[0]).toHaveTextContent("+₹9 (+6.1%)");
    expect(rows[1]).toHaveTextContent("-₹12.50 (-8.45%)");
    const subs = screen.getByRole("heading", { name: "Subscription snapshot" }).closest("section")!;
    expect(within(subs).getAllByText("1.5×").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("link", { name: /IPO Guru/ }).length).toBeGreaterThan(0);
  });

  it("shows lifecycle counts with their coverage window, never as market-wide totals", async () => {
    client = stubClient({ catalogue: fixtureCatalogue(), summary: fixtureSummary() });
    render(await MarketSnapshot());
    for (const label of ["Upcoming", "Open", "Closed", "Listed"]) expect(screen.getByText(label, { selector: "dt" })).toBeInTheDocument();
    expect(screen.getByText(/they are not\s+market-wide totals/)).toBeInTheDocument();
  });

  it("ranks GMP only among records with a comparable percentage reading", () => {
    const ranked = rankLatestGmp(
      [
        fixtureIpo({ id: "ipo_aaaaaaaaaaaaaaaaaaaa", gmp: { premiumPaise: 100, percentage: "1", observedAt: null } }),
        fixtureIpo({ id: "ipo_bbbbbbbbbbbbbbbbbbbb", gmp: null }),
        fixtureIpo({ id: "ipo_cccccccccccccccccccc", gmp: { premiumPaise: 5000, percentage: null, observedAt: null } }),
        fixtureIpo({ id: "ipo_dddddddddddddddddddd", gmp: { premiumPaise: 300, percentage: "9.5", observedAt: null } }),
      ],
      3,
    );
    expect(ranked.map((r) => r.id)).toEqual(["ipo_dddddddddddddddddddd", "ipo_aaaaaaaaaaaaaaaaaaaa"]);
  });

  it("has no detectable accessibility violations", async () => {
    client = stubClient({ catalogue: fixtureCatalogue() });
    const { container } = render(await MarketSnapshot());
    expect(await axe(container)).toHaveNoViolations();
  });
});
