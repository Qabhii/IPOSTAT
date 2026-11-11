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

  it("sets an explicit, design-system placeholder color (M2-05) rather than the browser/Tailwind default", () => {
    // jsdom doesn't compute real ::placeholder styles from Tailwind classes
    // (no stylesheet is loaded), so this checks the class is present; the
    // actual rendered contrast is verified in a Playwright test instead.
    render(<SearchInput name="search" label="Search by name" placeholder="e.g. Demo" />);
    expect(screen.getByLabelText("Search by name").className).toContain("placeholder:text-slate-600");
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = render(<SearchInput name="search" label="Search by name" />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
