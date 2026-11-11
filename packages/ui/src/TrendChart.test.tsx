import { render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";
import { TrendChart } from "./TrendChart";

describe("TrendChart", () => {
  it("renders an accessible svg with title and description", () => {
    render(
      <TrendChart
        title="GMP history"
        description="Synthetic GMP observations over time"
        points={[
          { label: "Day 1", value: 10 },
          { label: "Day 2", value: 15 },
        ]}
      />,
    );
    expect(screen.getByRole("img", { name: "GMP history" })).toBeInTheDocument();
  });

  it("falls back to a text message when every point is unavailable, instead of an empty chart", () => {
    render(
      <TrendChart
        title="GMP history"
        description="Synthetic GMP observations over time"
        points={[{ label: "Day 1", value: null }]}
      />,
    );
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByText(/No synthetic data points are available/)).toBeInTheDocument();
  });

  it("does not crash and still renders available points when some points are unavailable", () => {
    render(
      <TrendChart
        title="GMP history"
        description="Synthetic GMP observations over time"
        points={[
          { label: "Day 1", value: 10 },
          { label: "Day 2", value: null },
          { label: "Day 3", value: 20 },
        ]}
      />,
    );
    expect(screen.getByRole("img", { name: "GMP history" })).toBeInTheDocument();
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = render(
      <TrendChart
        title="GMP history"
        description="Synthetic GMP observations over time"
        points={[
          { label: "Day 1", value: 10 },
          { label: "Day 2", value: 15 },
        ]}
      />,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
