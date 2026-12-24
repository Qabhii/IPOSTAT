import { render, screen, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it, vi } from "vitest";

// Hero and MarketSnapshot are async server components with their own tests;
// stubbed here so the page's synchronous sections render.
vi.mock("@/components/home/Hero", () => ({ Hero: () => <section aria-label="hero stub"><h1>Research IPOs with Clarity and Confidence in India</h1></section> }));
vi.mock("@/components/home/MarketSnapshot", () => ({ MarketSnapshot: () => <section aria-label="snapshot stub" /> }));
vi.mock("@/components/home/IpoActivity", () => ({ IpoActivity: () => <section aria-label="activity stub" /> }));

const { default: LandingPage } = await import("./page");

describe("LandingPage", () => {
  it("keeps the premium composition: hero, value strip, feature suite and snapshot", () => {
    render(<LandingPage />);
    expect(screen.getByRole("region", { name: "hero stub" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "About IPO STAT" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /focused IPO research suite/ })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "activity stub" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "snapshot stub" })).toBeInTheDocument();
  });

  it("shows all five features; planned ones are labelled 'Planned' and are not links", () => {
    render(<LandingPage />);
    const suite = screen.getByRole("heading", { name: /focused IPO research suite/ }).closest("section")!;
    expect(within(suite).getAllByRole("listitem")).toHaveLength(5);
    for (const title of ["Advanced Screeners", "Research Insights"]) {
      const card = screen.getByRole("heading", { name: title }).closest("li")!;
      expect(within(card).getByText("Planned")).toBeInTheDocument();
      expect(within(card).queryByRole("link")).not.toBeInTheDocument();
    }
    for (const [title, href] of [["IPO Explorer", "/ipos"], ["Official Filings", "/ipos/filings"], ["Side-by-side Comparison", "/ipos/compare"]] as const) {
      const card = screen.getByRole("heading", { name: title }).closest("li")!;
      expect(within(card).getByRole("link")).toHaveAttribute("href", href);
    }
  });

  it("contains no invented IPO names or market figures, and no demo wording", () => {
    const { container } = render(<LandingPage />);
    const text = container.textContent ?? "";
    expect(text).not.toMatch(/₹\s?\d|\d+(\.\d+)?×/);
    expect(text).not.toMatch(/\b(demo|synthetic|prototype|coming soon)\b/i);
  });

  it("makes no recommendation, return, or user-statistic claims", () => {
    const { container } = render(<LandingPage />);
    const text = container.textContent ?? "";
    expect(text).not.toMatch(/\b(Positive|Neutral|Negative|Buy|Sell|Subscribe to|Avoid)\b/);
    expect(text).not.toMatch(/guarantee|assured|risk-free|returns? of|\d+[,\d]* (users|investors|customers)/i);
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = render(<LandingPage />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
