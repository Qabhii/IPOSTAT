import { render, screen, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ResearchClient } from "@/lib/research/client";
import { fixtureCatalogue, fixtureDetail, stubClient } from "@/test-support/researchFixtures";

let client: ResearchClient & { requests: unknown[] };
vi.mock("@/lib/research/client", () => ({ researchClient: () => client }));
const { default: ComparePage } = await import("./page");

const A = "ipo_aaaaaaaaaaaaaaaaaaaa";
const B = "ipo_bbbbbbbbbbbbbbbbbbbb";
const render_ = async (raw: Record<string, string> = {}) => render(await ComparePage({ searchParams: Promise.resolve(raw) }));

beforeEach(() => {
  client = stubClient({ catalogue: fixtureCatalogue(), detail: fixtureDetail() });
});

describe("Compare page", () => {
  it("asks for at least two IPOs", async () => {
    await render_({ a: A });
    expect(screen.getByText("Select at least two IPOs to compare.")).toBeInTheDocument();
  });

  it("ignores invalid and duplicate ids", async () => {
    await render_({ a: A, b: A, c: "demo-mb-01" });
    expect(client.requests.filter((r) => typeof r === "string" && r.startsWith("ipo_"))).toEqual([A]);
  });

  it("compares selected IPOs side by side", async () => {
    await render_({ a: A, b: B });
    const table = screen.getByRole("table", { name: "Comparison of the selected IPOs" });
    const band = within(table).getByRole("rowheader", { name: "Price band" }).closest("tr")!;
    expect(band).toHaveTextContent("₹140 – ₹148");
    expect(table).not.toHaveTextContent(/GMP/);
    const listing = within(table).getByRole("rowheader", { name: "Listing outcome" }).closest("tr")!;
    expect(listing).toHaveTextContent("Not listed yet");
    expect(screen.getByText(/Minimum investment is the minimum bid at the issue price/)).toBeInTheDocument();
  });

  it("shows a short honest state without data", async () => {
    client = stubClient({ catalogue: "provider-not-configured", detail: "provider-not-configured" });
    const { container } = await render_({ a: A, b: B });
    expect(screen.getAllByText("Live IPO data is not connected yet. No figures are shown.").length).toBeGreaterThan(0);
    expect(container.textContent).not.toMatch(/₹\d/);
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = await render_({ a: A, b: B });
    expect(await axe(container)).toHaveNoViolations();
  });
});
