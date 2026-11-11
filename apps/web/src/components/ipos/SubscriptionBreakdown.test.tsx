import { SYNTHETIC_SUBSCRIPTIONS } from "@ipo-stat/contracts";
import { render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";
import { SubscriptionBreakdown } from "./SubscriptionBreakdown";

describe("SubscriptionBreakdown", () => {
  const observations = SYNTHETIC_SUBSCRIPTIONS.filter((o) => o.ipoId === "demo-mb-01");

  it("renders an available multiple as a number, and an unavailable one as text, never as zero", () => {
    render(<SubscriptionBreakdown observations={observations} />);
    expect(screen.getByText(/2\.3x subscribed/)).toBeInTheDocument();
    expect(screen.getByText("Not yet available")).toBeInTheDocument();
    expect(screen.queryByText(/^0x subscribed$/)).not.toBeInTheDocument();
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = render(<SubscriptionBreakdown observations={observations} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
