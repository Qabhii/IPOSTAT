import { render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";
import { SearchInput } from "./SearchInput";

describe("SearchInput", () => {
  it("renders a labeled search field with the given name and default value", () => {
    render(<SearchInput name="search" label="Search by name" defaultValue="demo" />);
    const input = screen.getByLabelText("Search by name");
    expect(input).toHaveAttribute("name", "search");
    expect(input).toHaveAttribute("type", "search");
    expect(input).toHaveValue("demo");
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = render(<SearchInput name="search" label="Search by name" />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
