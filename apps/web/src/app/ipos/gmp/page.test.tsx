import { render, screen, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ResearchClient } from "@/lib/research/client";
import { fixtureCatalogue, fixtureIpo, stubClient } from "@/test-support/researchFixtures";

let client: ResearchClient & { requests: unknown[] };
vi.mock("@/lib/research/client", () => ({ researchClient: () => client }));
const { default: GmpPage } = await import("./page");

const render_ = async (raw: Record<string, string> = {}) => render(await GmpPage({ searchParams: Promise.resolve(raw) }));

beforeEach(() => {
  client = stubClient({ catalogue: fixtureCatalogue([fixtureIpo()]) });
});

describe("GMP tab", () => {
  it("requests only IPOs with GMP, ranked by percentage, with the board filter", async () => {
    await render_({ offeringType: "sme", page: "2" });
    expect(client.requests[0]).toEqual({ board: "sme", hasGmp: true, sort: "gmpPercent", dir: "desc", page: 2, pageSize: 25 });
  });

  it("shows GMP, percentage, cap price, reading time and a source link; marks the tab current", async () => {
    await render_();
    const row = screen.getByRole("link", { name: "Fixture Alpha Test Ltd" }).closest("tr")!;
    expect(row).toHaveTextContent("-₹12.50");
    expect(row).toHaveTextContent("-8.45%");
    expect(row).toHaveTextContent("₹148");
    expect(row).toHaveTextContent("23 Nov 2026, 12:36 IST");
    expect(within(row).getByRole("link", { name: /IPO Guru/ })).toHaveAttribute("href", "https://www.ipoguru.in/ipo/fixture-alpha-test-ipo");
    expect(screen.getByRole("link", { name: "GMP" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByText(/does not predict or guarantee listing price/)).toBeInTheDocument();
  });

  it("shows a short honest state without data", async () => {
    client = stubClient({ catalogue: "provider-not-configured" });
    const { container } = await render_();
    expect(screen.getByText("Live IPO data is not connected yet. No figures are shown.")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/₹\d/);
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = await render_();
    expect(await axe(container)).toHaveNoViolations();
  });
});
