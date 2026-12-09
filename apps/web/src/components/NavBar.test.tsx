import { fireEvent, render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";
import { NavBar } from "./NavBar";

describe("NavBar", () => {
  it("exposes a single primary navigation landmark", () => {
    render(<NavBar />);
    expect(screen.getByRole("navigation", { name: "Primary" })).toBeInTheDocument();
  });

  it("links the IPO STAT wordmark to the home page", () => {
    render(<NavBar />);
    expect(screen.getByRole("link", { name: /IPO STAT/ })).toHaveAttribute("href", "/");
  });

  it("links IPO Explorer to its real route", () => {
    render(<NavBar />);
    expect(screen.getByRole("link", { name: "IPO Explorer" })).toHaveAttribute("href", "/ipos");
  });

  it("keeps the planned sections discoverable as disabled text marked 'Planned', never as links or buttons", () => {
    render(<NavBar />);
    for (const label of ["Research", "Screeners", "Watchlist", "Dashboard", "Sign in"]) {
      const item = screen.getByText(label, { exact: true });
      expect(item.closest("li")).toHaveTextContent(/Planned/);
      expect(item.closest("li")).toHaveTextContent(/not available yet/);
      expect(item.closest("li")).not.toHaveTextContent(/soon|demo|prototype/i);
      expect(screen.queryByRole("link", { name: new RegExp(label) })).not.toBeInTheDocument();
    }
    // The only button is the mobile "More" toggle; there is no sign-in button.
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByRole("button", { name: /More/ })).toBeInTheDocument();
  });

  it("toggles the planned-sections list with a button that reports its expanded state", () => {
    render(<NavBar />);
    const toggle = screen.getByRole("button", { name: /More/ });
    const list = document.getElementById(toggle.getAttribute("aria-controls") ?? "");
    expect(list).not.toBeNull();
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(list?.className).toMatch(/(^|\s)hidden(\s|$)/);

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(list?.className).not.toMatch(/(^|\s)hidden(\s|$)/);
  });

  it("closes the list on Escape and returns focus to the toggle", () => {
    render(<NavBar />);
    const toggle = screen.getByRole("button", { name: /More/ });
    fireEvent.click(toggle);
    fireEvent.keyDown(screen.getByRole("navigation", { name: "Primary" }), { key: "Escape" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveFocus();
  });

  it("has no detectable accessibility violations, closed or open", async () => {
    const { container } = render(<NavBar />);
    expect(await axe(container)).toHaveNoViolations();
    fireEvent.click(screen.getByRole("button", { name: /More/ }));
    expect(await axe(container)).toHaveNoViolations();
  });
});
