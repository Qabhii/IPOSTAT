import { render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";
import { Card } from "./Card";

describe("Card", () => {
  it("renders its children", () => {
    render(
      <Card>
        <p>Demo IPO details</p>
      </Card>,
    );
    expect(screen.getByText("Demo IPO details")).toBeInTheDocument();
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = render(
      <Card>
        <p>Demo IPO details</p>
      </Card>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
