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
});
