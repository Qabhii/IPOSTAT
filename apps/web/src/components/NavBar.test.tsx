import { render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";
import { NavBar } from "./NavBar";

describe("NavBar", () => {
  it("exposes a single primary navigation landmark", () => {
    render(<NavBar />);
    expect(screen.getByRole("navigation", { name: "Primary" })).toBeInTheDocument();
  });

  it("links Home to the live landing page", () => {
    render(<NavBar />);
    expect(screen.getByRole("link", { name: /IPO STAT/ })).toHaveAttribute("href", "/");
  });

  it("marks not-yet-built sections as unavailable rather than linking to dead routes", () => {
    render(<NavBar />);
    expect(screen.getByText("IPO explorer")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /IPO explorer/ })).not.toBeInTheDocument();
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = render(<NavBar />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
