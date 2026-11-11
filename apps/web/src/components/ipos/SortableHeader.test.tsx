import { parseExplorerQuery } from "@ipo-stat/contracts";
import { render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";
import { SortableHeader } from "./SortableHeader";

describe("SortableHeader", () => {
  it("announces the current sort state and the next action via its accessible name", () => {
    const query = parseExplorerQuery({ sortBy: "name", sortDirection: "asc" });
    render(<SortableHeader query={query} field="name" label="Name" />);
    const link = screen.getByRole("link");
    expect(link.getAttribute("aria-label")).toMatch(/currently ascending/);
    expect(link.getAttribute("aria-label")).toMatch(/sort descending/);
  });

  it("announces 'not sorted' for a field that isn't the active sort", () => {
    const query = parseExplorerQuery({ sortBy: "name", sortDirection: "asc" });
    render(<SortableHeader query={query} field="openDate" label="Open" />);
    expect(screen.getByRole("link").getAttribute("aria-label")).toMatch(/not sorted/);
  });

  it("has no detectable accessibility violations", async () => {
    const query = parseExplorerQuery({});
    const { container } = render(<SortableHeader query={query} field="name" label="Name" />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
