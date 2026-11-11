import { render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";
import { MetricStat } from "./MetricStat";

describe("MetricStat", () => {
  it("renders the label, value, and as-of time", () => {
    render(<MetricStat label="Price band" value="₹210.00 – ₹222.00" asOf="2026-11-11" />);
    expect(screen.getByText("Price band")).toBeInTheDocument();
    expect(screen.getByText("₹210.00 – ₹222.00")).toBeInTheDocument();
    expect(screen.getByText(/As of 2026-11-11/)).toBeInTheDocument();
  });

  it("shows the synthetic badge only when requested", () => {
    const { rerender } = render(<MetricStat label="GMP" value="₹18.00" isSynthetic />);
    expect(screen.getByText(/synthetic demo data/i)).toBeInTheDocument();

    rerender(<MetricStat label="GMP" value="₹18.00" />);
    expect(screen.queryByText(/synthetic demo data/i)).not.toBeInTheDocument();
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = render(<MetricStat label="Lot size" value="65 shares" isSynthetic />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
