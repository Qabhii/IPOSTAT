import { render, screen, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it, vi } from "vitest";

// MarketSnapshot is an async server component with its own tests; here it is
// replaced so the synchronous landing sections can be rendered.
vi.mock("@/components/home/MarketSnapshot", () => ({ MarketSnapshot: () => <section aria-label="snapshot stub" /> }));

const { default: LandingPage } = await import("./page");

describe("LandingPage", () => {
  it("renders the approved headline", () => {
    render(<LandingPage />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Research IPOs with Clarity and Confidence in India",
    );
  });

  it("links only to real routes, never to retired demo IPO pages", () => {
    const { container } = render(<LandingPage />);
    const hrefs = [...container.querySelectorAll("a")].map((a) => a.getAttribute("href") ?? "");
    expect(hrefs.length).toBeGreaterThan(2);
    for (const href of hrefs) {
      expect(href === "/" || href === "/ipos" || href.startsWith("/ipos?"), href).toBe(true);
      expect(href).not.toContain("demo");
    }
  });

  it("contains no invented IPO names or market figures", () => {
    const { container } = render(<LandingPage />);
    const text = container.textContent ?? "";
    expect(text).not.toMatch(/₹\s?\d|\d+(\.\d+)?×/);
    expect(text).not.toMatch(/Demo [A-Z]|\(synthetic\)/);
    expect(text).not.toMatch(/synthetic demo data/i);
  });

  it("explains where data comes from, without figures", () => {
    render(<LandingPage />);
    const panel = screen.getByRole("region", { name: "What you see, and where it comes from" });
    expect(within(panel).getByText(/never as zero or demo values/)).toBeInTheDocument();
  });

  it("marks planned features as 'Coming soon' without links", () => {
    render(<LandingPage />);
    for (const title of ["Advanced Screeners", "Research Insights"]) {
      const card = screen.getByRole("heading", { name: title }).closest("li")!;
      expect(within(card).getByText("Coming soon")).toBeInTheDocument();
      expect(within(card).queryByRole("link")).not.toBeInTheDocument();
    }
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
