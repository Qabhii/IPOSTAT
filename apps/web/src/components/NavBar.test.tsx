import { render, screen, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";
import { NavBar } from "./NavBar";

describe("NavBar", () => {
  it("links only to sections that exist", () => {
    render(<NavBar />);
    const nav = screen.getByRole("navigation", { name: "Primary" });
    expect(within(nav).getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(["/", "/ipos"]);
    expect(within(nav).queryByRole("button")).not.toBeInTheDocument();
  });

  it("does not advertise unbuilt features", () => {
    const { container } = render(<NavBar />);
    expect(container.textContent).not.toMatch(/soon|sign in|watchlist|dashboard|screener/i);
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = render(<NavBar />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
