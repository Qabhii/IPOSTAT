import { SYNTHETIC_GMP, sortGmpHistoryChronologically } from "@ipo-stat/contracts";
import { render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";
import { GmpHistorySection } from "./GmpHistoryChart";

describe("GmpHistorySection", () => {
  const observations = sortGmpHistoryChronologically(
    SYNTHETIC_GMP.filter((o) => o.ipoId === "demo-mb-01"),
  );

  it("renders both the chart and the observations table", () => {
    render(<GmpHistorySection ipoName="Demo Mainboard Holdings Ltd" observations={observations} />);
    expect(screen.getByRole("img", { name: /GMP history for Demo Mainboard/ })).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
  });

  it("labels an unavailable observation explicitly rather than showing a zero amount", () => {
    render(<GmpHistorySection ipoName="Demo Mainboard Holdings Ltd" observations={observations} />);
    expect(screen.getByText(/Unavailable —/)).toBeInTheDocument();
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = render(
      <GmpHistorySection ipoName="Demo Mainboard Holdings Ltd" observations={observations} />,
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it("renders a genuine gap (two polyline segments), not a continuous line, across a mid-sequence unavailable observation (M2-03)", () => {
    // demo-mb-03's fixture is deliberately available -> unavailable -> available.
    const midGapObservations = sortGmpHistoryChronologically(
      SYNTHETIC_GMP.filter((o) => o.ipoId === "demo-mb-03"),
    );
    expect(midGapObservations.map((o) => o.gmp.status)).toEqual([
      "available",
      "unavailable",
      "available",
      "available",
    ]);

    const { container } = render(
      <GmpHistorySection ipoName="Demo Specialty Chemicals Ltd" observations={midGapObservations} />,
    );
    const polylines = container.querySelectorAll("polyline");
    // One segment before the gap, one after — never a single line spanning
    // across the missing point as if it had a value.
    expect(polylines.length).toBeGreaterThanOrEqual(2);

    // The table must list the unavailable row in its real chronological
    // position (second of four), not moved to the end.
    const rows = screen.getAllByRole("row").slice(1); // drop the header row
    expect(rows[1]).toHaveTextContent("Unavailable");
    expect(rows[0]).not.toHaveTextContent("Unavailable");
    expect(rows[2]).not.toHaveTextContent("Unavailable");
  });
});
