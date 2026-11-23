import { render, screen, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ResearchClient } from "@/lib/research/client";
import { fixtureCatalogue, fixtureIpo, stubClient } from "@/test-support/researchFixtures";

let client: ResearchClient & { requests: unknown[] };
vi.mock("@/lib/research/client", () => ({ researchClient: () => client }));
const { MarketSnapshot } = await import("./MarketSnapshot");

beforeEach(() => {
  client = stubClient({});
});

describe("MarketSnapshot", () => {
  it("shows one honest state and no figures when there is no data", async () => {
    client = stubClient({ catalogue: "provider-not-configured" });
    const { container } = render(await MarketSnapshot());
    expect(screen.getByText("No authorized data provider connected yet")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(container.textContent).not.toMatch(/₹\d/);
  });

  it("requests open, upcoming, recently closed and recently listed lists by date", async () => {
    client = stubClient({ catalogue: fixtureCatalogue() });
    render(await MarketSnapshot());
    expect(client.requests).toEqual([
      { status: "open", sort: "closeDate", dir: "asc", pageSize: 5 },
      { status: "upcoming", sort: "openDate", dir: "asc", pageSize: 5 },
      { status: "closed", sort: "closeDate", dir: "desc", pageSize: 5 },
      { status: "listed", sort: "closeDate", dir: "desc", pageSize: 5 },
    ]);
    for (const title of ["Open now", "Upcoming", "Recently closed", "Recently listed"]) {
      expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
    }
    expect(screen.getAllByRole("link", { name: /IPO Guru/ }).length).toBeGreaterThan(0);
  });

  it("renders records with the unofficial GMP, and missing values as missing", async () => {
    client = stubClient({ catalogue: fixtureCatalogue([fixtureIpo({ subscriptionTotalTimes: null, listing: null })]) });
    render(await MarketSnapshot());
    const open = screen.getByRole("heading", { name: "Open now" }).closest("section")!;
    expect(within(open).getByText("-₹12.50")).toBeInTheDocument();
    const closed = screen.getByRole("heading", { name: "Recently closed" }).closest("section")!;
    expect(within(closed).getByText("Not published")).toBeInTheDocument();
  });

  it("has no detectable accessibility violations", async () => {
    client = stubClient({ catalogue: fixtureCatalogue() });
    const { container } = render(await MarketSnapshot());
    expect(await axe(container)).toHaveNoViolations();
  });
});
