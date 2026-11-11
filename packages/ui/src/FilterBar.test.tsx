import { render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";
import { FilterBar } from "./FilterBar";

const groups = [
  {
    legend: "Category",
    options: [
      { label: "All", href: "/ipos", active: true },
      { label: "Mainboard", href: "/ipos?offeringType=mainboard", active: false },
    ],
  },
];

describe("FilterBar", () => {
  it("marks the active option with aria-current", () => {
    render(<FilterBar groups={groups} />);
    expect(screen.getByRole("link", { name: "All" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("link", { name: "Mainboard" })).not.toHaveAttribute("aria-current");
  });

  it("links to the href the caller supplied (filters are plain GET navigation)", () => {
    render(<FilterBar groups={groups} />);
    expect(screen.getByRole("link", { name: "Mainboard" })).toHaveAttribute(
      "href",
      "/ipos?offeringType=mainboard",
    );
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = render(<FilterBar groups={groups} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
