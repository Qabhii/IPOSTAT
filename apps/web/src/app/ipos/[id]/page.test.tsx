import { render, screen, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ResearchClient } from "@/lib/research/client";
import { FIXTURE_RHP_URL, fixtureDetail, stubClient } from "@/test-support/researchFixtures";

let client: ResearchClient & { requests: unknown[] };
vi.mock("@/lib/research/client", () => ({ researchClient: () => client }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

const { default: IpoDetailPage } = await import("./page");

async function renderDetail(id = "ipo_aaaaaaaaaaaaaaaaaaaa") {
  return render(await IpoDetailPage({ params: Promise.resolve({ id }) }));
}

beforeEach(() => {
  client = stubClient({ detail: fixtureDetail() });
});

describe("IpoDetailPage", () => {
  it("renders the research layout: summary band, subscription, dates, issue details, documents and source", async () => {
    await renderDetail();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Fixture Alpha Test Ltd");
    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(crumbs).getByRole("link", { name: "IPO Explorer" })).toHaveAttribute("href", "/ipos");
    const band = screen.getByRole("banner");
    for (const label of ["Price band", "Lot size", "Opens", "Closes"]) expect(within(band).getByText(label)).toBeInTheDocument();
    expect(within(band).getByText("₹140 – ₹148")).toBeInTheDocument();
    expect(within(band).getByText("101 shares")).toBeInTheDocument();
    for (const name of ["Subscription by category", "Important dates", "Issue details", "Official documents", "Source and methodology"]) {
      expect(screen.getByRole("heading", { name })).toBeInTheDocument();
    }
    expect(screen.getByText("₹14,948")).toBeInTheDocument();
    expect(screen.getByText(/Planned for 27 Nov 2026\. No listing result is in the official documents held/)).toBeInTheDocument();
    expect(screen.getAllByText("planned").length).toBe(4);
    expect(screen.getByRole("link", { name: /Source page/ })).toHaveAttribute("href", FIXTURE_RHP_URL);
    expect(screen.getByText(/Last checked 23 Nov 2026, 14:00 IST/)).toBeInTheDocument();
    expect(screen.getByText(/Nothing here is investment advice/)).toBeInTheDocument();
  });

  it("shows only published subscription categories as bars, a blank as not published (not zero)", async () => {
    await renderDetail();
    const section = screen.getByRole("heading", { name: "Subscription by category" }).closest("section")!;
    expect(within(section).getAllByRole("listitem")).toHaveLength(3);
    const retail = within(section).getByText("RETAIL").closest("li")!;
    expect(retail).toHaveTextContent("Not published");
    expect(retail).not.toHaveTextContent("0×");
    expect(within(section).getByText("0.5×")).toBeInTheDocument();
    expect(within(section).queryByText("NII")).not.toBeInTheDocument();
  });

  it("lists every filed version with its date, type and official link", async () => {
    await renderDetail();
    const table = screen.getByRole("table", { name: "Offer documents filed for this issue" });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows[0]).toHaveTextContent("Red herring prospectus");
    expect(rows[0]).toHaveTextContent("16 Nov 2026");
    expect(within(rows[0]!).getByRole("link")).toHaveAttribute("href", FIXTURE_RHP_URL);
    expect(rows[1]).toHaveTextContent("Draft red herring prospectus (version 2)");
  });

  it("says where each figure was read", async () => {
    await renderDetail();
    const sources = screen.getByText("Where each figure comes from").closest("details")!;
    expect(sources).toHaveTextContent("Planned opening date:Cover page, offer programme");
    expect(sources).toHaveTextContent("Price band, high:location not recorded");
  });

  it("does not mark confirmed dates as planned, and shows a close only with its trading date", async () => {
    client = stubClient({
      detail: fixtureDetail({
        status: "listed",
        listingConfirmed: true,
        dateBasis: { open: "confirmed", close: "confirmed", allotment: "confirmed", listing: "confirmed" },
        listing: { listingPricePaise: 15_000, listingGainPercent: null },
        lastClose: { pricePaise: 15_525, tradingDate: "2026-12-01" },
      }),
    });
    await renderDetail();
    expect(screen.queryByText("planned")).not.toBeInTheDocument();
    expect(within(screen.getByRole("banner")).getByText("Opened")).toBeInTheDocument();
    expect(screen.getByText("₹155.25")).toHaveTextContent("on 1 Dec 2026");
  });

  it("labels a calculated minimum investment as calculated", async () => {
    client = stubClient({ detail: fixtureDetail({ minInvestmentPaise: null }) });
    await renderDetail();
    expect(screen.getByText("₹14,948")).toHaveTextContent("Calculated: minimum bid × top of price band");
  });

  it("says plainly when subscription figures or documents are missing", async () => {
    client = stubClient({ detail: fixtureDetail({ subscription: { status: "unavailable" }, documents: [], citations: [] }) });
    await renderDetail();
    expect(screen.getByText(/Subscription figures are published by the exchanges/)).toBeInTheDocument();
    expect(screen.getByText(/No filing for this company is in the official lists/)).toBeInTheDocument();
  });

  it("returns 404 for unknown ids, including the retired demo ids", async () => {
    client = stubClient({ detail: "not-found" });
    await expect(renderDetail("ipo_bbbbbbbbbbbbbbbbbbbb")).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(renderDetail("demo-mb-01")).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("keeps the summary band and shows an honest state, with no figures, when data is unavailable", async () => {
    client = stubClient({ detail: "provider-not-configured" });
    const { container } = await renderDetail();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("IPO research");
    expect(screen.getByText("No IPO data has been collected yet")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/₹\d/);
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = await renderDetail();
    expect(await axe(container)).toHaveNoViolations();
  });
});
