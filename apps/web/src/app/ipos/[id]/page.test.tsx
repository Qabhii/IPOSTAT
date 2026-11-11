import { render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";
import IpoDetailPage from "./page";

/**
 * Full research-page test (M2-03): invokes the real async Server
 * Component against the real fixture data for the IPO whose GMP history
 * deliberately has a mid-sequence gap (available -> unavailable ->
 * available), end to end — not just the GmpHistorySection in isolation.
 */
async function renderDetail(id: string) {
  const element = await IpoDetailPage({ params: Promise.resolve({ id }) });
  return render(element);
}

describe("IpoDetailPage", () => {
  it("renders every section for an IPO with a mid-sequence GMP gap, in the correct temporal order", async () => {
    await renderDetail("demo-mb-03");
    expect(screen.getByRole("heading", { name: "Demo Specialty Chemicals Ltd (synthetic)" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Subscription by category" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "GMP history" })).toBeInTheDocument();

    const polylines = document.querySelectorAll("polyline");
    expect(polylines.length).toBeGreaterThanOrEqual(2);

    const rows = screen.getAllByRole("row").slice(1);
    expect(rows[1]).toHaveTextContent("Unavailable");
  });

  it("selects the latest price band on the real page, not just in the component in isolation", async () => {
    await renderDetail("demo-mb-01");
    expect(screen.getByText(/₹210.00/)).toBeInTheDocument();
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = await renderDetail("demo-mb-03");
    expect(await axe(container)).toHaveNoViolations();
  });
});
