import { render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";
import IpoExplorerPage from "./page";

/**
 * This route is an async Server Component. It is invoked directly here
 * (as a plain async function) and the resolved JSX is rendered with
 * Testing Library — it never touches a real Next.js server, so this
 * exercises exactly the filter/search/sort/pagination wiring, not routing.
 */
async function renderExplorer(raw: Record<string, string | string[] | undefined>) {
  const element = await IpoExplorerPage({ searchParams: Promise.resolve(raw) });
  return render(element);
}

describe("IpoExplorerPage", () => {
  it("renders the full synthetic IPO set by default, 10 per page", async () => {
    await renderExplorer({});
    const rows = screen.getAllByRole("row");
    // header row + up to 10 data rows
    expect(rows.length).toBeLessThanOrEqual(11);
    expect(screen.getByText(/Page 1 of/)).toBeInTheDocument();
  });

  it("filtering by category reduces the list to only matching IPOs", async () => {
    await renderExplorer({ offeringType: "sme", pageSize: "50" });
    expect(screen.queryByText(/Demo Mainboard/)).not.toBeInTheDocument();
    expect(screen.getByText(/Demo SME Fabrics/)).toBeInTheDocument();
  });

  it("search matches by name, case-insensitively", async () => {
    await renderExplorer({ search: "mainboard holdings" });
    expect(screen.getByText("Demo Mainboard Holdings Ltd (synthetic)")).toBeInTheDocument();
  });

  it("shows the empty state when no IPO matches the filters", async () => {
    await renderExplorer({ search: "no such ipo exists" });
    expect(screen.getByText("No IPOs match these filters.")).toBeInTheDocument();
  });

  it("each IPO name links to its detail page", async () => {
    await renderExplorer({ pageSize: "50" });
    const link = screen.getByRole("link", { name: "Demo Mainboard Holdings Ltd (synthetic)" });
    expect(link).toHaveAttribute("href", "/ipos/demo-mb-01");
  });

  it("shows the third-party live GMP section, gated off outside next dev (A07 local only)", async () => {
    await renderExplorer({});
    expect(screen.getByRole("heading", { name: "Live grey market premium" })).toBeInTheDocument();
    expect(screen.getByText(/turned off in this build/)).toBeInTheDocument();
    expect(document.querySelector("iframe")).toBeNull();
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = await renderExplorer({});
    expect(await axe(container)).toHaveNoViolations();
  });

  it("reports the visible range from the actual paged result", async () => {
    await renderExplorer({ pageSize: "5", page: "2" });
    expect(screen.getByText("Showing 6–10 of 20")).toBeInTheDocument();
  });

  it("reports no matches instead of an impossible range when the result is empty", async () => {
    await renderExplorer({ search: "no such ipo exists" });
    expect(screen.getByText("No matching IPOs")).toBeInTheDocument();
    expect(screen.queryByText(/Showing \d/)).not.toBeInTheDocument();
  });

  it("shows formatted calendar dates and status labels, not raw ISO dates or 'draft'", async () => {
    const { container } = await renderExplorer({ pageSize: "50" });
    const table = container.querySelector("table")!;
    expect(table.textContent).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(table.textContent).not.toMatch(/\bdraft\b/i);
    expect(screen.getAllByText("10 Nov 2026").length).toBeGreaterThan(0);
  });
});
