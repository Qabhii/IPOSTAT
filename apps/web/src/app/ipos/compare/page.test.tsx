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

  it("compares selected IPOs side by side, with GMP reading times and labelled movement", async () => {
    await render_({ a: A, b: B });
    const table = screen.getByRole("table", { name: "Comparison of the selected IPOs" });
    const gmpRow = within(table).getByRole("rowheader", { name: "Latest GMP (unofficial)" }).closest("tr")!;
    expect(gmpRow).toHaveTextContent("-₹12.50 (-8.45% of cap price)");
    expect(gmpRow).toHaveTextContent("reported 23 Nov 2026, 12:36 IST");
    const move = within(table).getByRole("rowheader", { name: "GMP movement (day-wise history)" }).closest("tr")!;
    expect(move).toHaveTextContent("₹5 → -₹12.50 (-₹17.50)");
    expect(move).toHaveTextContent("20 Nov 2026 to 23 Nov 2026");
    const listing = within(table).getByRole("rowheader", { name: "Listing outcome" }).closest("tr")!;
    expect(listing).toHaveTextContent("Not listed yet");
    expect(screen.getByText(/readings taken at different times are not directly comparable/)).toBeInTheDocument();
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
