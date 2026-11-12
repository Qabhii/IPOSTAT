import { SYNTHETIC_SUBSCRIPTIONS } from "@ipo-stat/contracts";
import { render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";
import { SubscriptionBreakdown } from "./SubscriptionBreakdown";

describe("SubscriptionBreakdown", () => {
  const observations = SYNTHETIC_SUBSCRIPTIONS.filter((o) => o.ipoId === "demo-mb-01");

  it("renders an available multiple as a number, and an unavailable one as text, never as zero", () => {
    render(<SubscriptionBreakdown observations={observations} />);
    expect(screen.getByText("2.3×")).toBeInTheDocument();
    expect(screen.getByText("Not yet available")).toBeInTheDocument();
    expect(screen.queryByText(/^0(\.0)?×$/)).not.toBeInTheDocument();
  });

  it("draws no bar for an unavailable category, so it can't be read as 0×", () => {
    const { container } = render(<SubscriptionBreakdown observations={observations} />);
    const qibRow = screen.getByText("QIB").closest("li")!;
    expect(qibRow.querySelector("[style]")).toBeNull();
    // Nor an empty track that could look like a zero-length bar.
    expect(qibRow.querySelector(".bg-paper-200")).toBeNull();
    // Available categories do get a bar.
    expect(container.querySelectorAll("li [style]")).toHaveLength(2);
  });

  it("formats the as-of time without raw ISO timestamps", () => {
    render(<SubscriptionBreakdown observations={observations} />);
    expect(screen.queryByText(/T12:00:00/)).not.toBeInTheDocument();
    expect(screen.getAllByText(/As of 13 Nov 2026, 12:00 IST/).length).toBeGreaterThan(0);
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = render(<SubscriptionBreakdown observations={observations} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
