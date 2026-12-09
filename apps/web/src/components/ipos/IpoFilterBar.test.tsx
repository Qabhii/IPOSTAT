import { parseExplorerQuery } from "@ipo-stat/contracts";
import { render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";
import { IpoFilterBar } from "./IpoFilterBar";

describe("IpoFilterBar", () => {
  it("marks the matching category and status options as active", () => {
    const query = parseExplorerQuery({ offeringType: "sme", status: "listed" });
    render(<IpoFilterBar query={query} />);
    expect(screen.getByRole("link", { name: "SME" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("link", { name: "Listed" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("link", { name: "Mainboard" })).not.toHaveAttribute("aria-current");
  });

  it("labels the draft status as 'Upcoming' without changing the underlying value", () => {
    const query = parseExplorerQuery({ status: "draft" });
    render(<IpoFilterBar query={query} />);
    const link = screen.getByRole("link", { name: "Upcoming" });
    expect(link).toHaveAttribute("aria-current", "true");
    expect(link.getAttribute("href")).toContain("status=draft");
  });

  it("has no detectable accessibility violations", async () => {
    const query = parseExplorerQuery({});
    const { container } = render(<IpoFilterBar query={query} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
