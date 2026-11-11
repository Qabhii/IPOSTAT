import { render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";
import { Badge, SyntheticDataBadge } from "./Badge";

describe("Badge", () => {
  it("renders children", () => {
    render(<Badge tone="info">MAINBOARD</Badge>);
    expect(screen.getByText("MAINBOARD")).toBeInTheDocument();
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = render(<Badge tone="warning">Delayed</Badge>);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("SyntheticDataBadge", () => {
  it("always discloses that the data is synthetic", () => {
    render(<SyntheticDataBadge />);
    expect(screen.getByText(/synthetic demo data/i)).toBeInTheDocument();
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = render(<SyntheticDataBadge />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
