import { render, screen, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ResearchClient } from "@/lib/research/client";
import { fixtureDetail, stubClient } from "@/test-support/researchFixtures";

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
  it("renders the research layout: summary band, subscription, dates, GMP, issue details and source", async () => {
    await renderDetail();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Fixture Alpha Test Ltd");
    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(crumbs).getByRole("link", { name: "IPO Explorer" })).toHaveAttribute("href", "/ipos");
    const band = screen.getByRole("banner");
    for (const label of ["Price band", "Lot size", "Open date", "Close date"]) expect(within(band).getByText(label)).toBeInTheDocument();
    expect(within(band).getByText("₹140 – ₹148")).toBeInTheDocument();
    expect(within(band).getByText("101 shares")).toBeInTheDocument();
    for (const name of ["Subscription by category", "Important dates", "GMP history", "Issue details", "Source and methodology"]) {
      expect(screen.getByRole("heading", { name })).toBeInTheDocument();
    }
    expect(screen.getByText("₹14,948")).toBeInTheDocument();
    expect(screen.getByText("Listing not confirmed yet; expected 27 Nov 2026.")).toBeInTheDocument();
    expect(screen.getByText("Listing (expected)")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Source page/ })).toHaveAttribute("href", "https://www.ipoguru.in/ipo/fixture-alpha-test-ipo");
    expect(screen.getByText(/Last updated 23 Nov 2026, 14:00 IST/)).toBeInTheDocument();
    expect(screen.getAllByText(/does not predict or guarantee listing price/).length).toBeGreaterThan(0);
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

  it("plots GMP history with a real gap and keeps zero and negative readings", async () => {
    const { container } = await renderDetail();
    expect(screen.getByRole("img", { name: /GMP history for Fixture Alpha Test Ltd/ })).toBeInTheDocument();
    expect(container.querySelectorAll("polyline").length).toBeGreaterThanOrEqual(2);
    const table = screen.getByRole("table", { name: "Daily GMP readings" });
    expect(within(table).getByText("No reading that day")).toBeInTheDocument();
    expect(within(table).getByText("₹0")).toBeInTheDocument();
    expect(within(table).getByText("-₹12.50")).toBeInTheDocument();
  });

  it("says when a section is outside the data plan, instead of showing it empty", async () => {
    client = stubClient({
      detail: fixtureDetail({ gmpHistory: { status: "not-in-plan" }, subscription: { status: "unavailable" } }),
    });
    await renderDetail();
    expect(screen.getByText(/GMP history is not included in IPO STAT’s current data plan/)).toBeInTheDocument();
    expect(screen.getByText(/Subscription figures are unavailable from the provider right now/)).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /GMP history/ })).not.toBeInTheDocument();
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
    expect(screen.getByText("IPO data source not connected yet")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/₹\d/);
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = await renderDetail();
    expect(await axe(container)).toHaveNoViolations();
  });
});
