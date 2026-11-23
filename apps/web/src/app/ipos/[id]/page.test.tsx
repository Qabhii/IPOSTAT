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
  it("renders the issue, timeline, subscription, GMP, listing and source", async () => {
    await renderDetail();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Fixture Alpha Test Ltd");
    expect(screen.getByText("₹140 – ₹148")).toBeInTheDocument();
    expect(screen.getByText("101 shares")).toBeInTheDocument();
    expect(screen.getByText("₹14,948")).toBeInTheDocument();
    const timeline = screen.getByRole("heading", { name: "Timeline" }).closest("section")!;
    expect(within(timeline).getByText("20 Nov 2026")).toBeInTheDocument();
    expect(screen.getByText("Not listed yet.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Source page/ })).toHaveAttribute(
      "href",
      "https://www.ipoguru.in/ipo/fixture-alpha-test-ipo",
    );
    expect(screen.getByText(/does not predict or guarantee listing price/)).toBeInTheDocument();
  });

  it("shows only published subscription categories, a blank as missing (not zero)", async () => {
    await renderDetail();
    const table = screen.getByRole("table", { name: /Subscription by investor category/ });
    expect(within(table).getAllByRole("row")).toHaveLength(4); // header + 3 published categories
    const retail = within(table).getByText("Retail").closest("tr")!;
    expect(retail).toHaveTextContent("Blank in exchange data");
    expect(retail).not.toHaveTextContent("0×");
    expect(within(table).queryByText(/NII/)).not.toBeInTheDocument();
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
    expect(screen.getByText(/Subscription data is unavailable from the provider right now/)).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /GMP history/ })).not.toBeInTheDocument();
  });

  it("returns 404 for unknown ids, including the retired demo ids", async () => {
    client = stubClient({ detail: "not-found" });
    await expect(renderDetail("ipo_bbbbbbbbbbbbbbbbbbbb")).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(renderDetail("demo-mb-01")).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("shows an honest state, with no figures, when data is unavailable", async () => {
    client = stubClient({ detail: "provider-not-configured" });
    const { container } = await renderDetail();
    expect(screen.getByText("No authorized data provider connected yet")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/₹\d/);
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = await renderDetail();
    expect(await axe(container)).toHaveNoViolations();
  });
});
