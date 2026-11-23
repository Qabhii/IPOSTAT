import { SYNTHETIC_IPOS } from "@ipo-stat/contracts";
import { render, screen, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";
import LandingPage from "./page";

const VALID_IDS = new Set(SYNTHETIC_IPOS.map((ipo) => ipo.id));

function isExistingRoute(href: string): boolean {
  const [path, query] = href.split("?");
  if (path === "/" || path === "/ipos") {
    // Only query parameters the Explorer actually understands.
    return !query || new URLSearchParams(query).toString().split("&").every((kv) => /^(status|offeringType|search|sortBy|sortDirection|page|pageSize)=/.test(kv));
  }
  const match = /^\/ipos\/([^/]+)$/.exec(path ?? "");
  return Boolean(match && VALID_IDS.has(match[1]!));
}

describe("LandingPage", () => {
  it("renders the approved headline", () => {
    render(<LandingPage />);
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1).toHaveTextContent("Research IPOs with Clarity and Confidence in India");
  });

  it("points both calls to action at real destinations", () => {
    render(<LandingPage />);
    expect(screen.getByRole("link", { name: /Explore IPOs/ })).toHaveAttribute("href", "/ipos");
    expect(screen.getByRole("link", { name: /View Research Demo/ })).toHaveAttribute("href", "/ipos/demo-mb-01");
  });

  it("links only to routes that exist", () => {
    const { container } = render(<LandingPage />);
    const hrefs = [...container.querySelectorAll("a")].map((a) => a.getAttribute("href") ?? "");
    expect(hrefs.length).toBeGreaterThan(5);
    for (const href of hrefs) {
      expect(isExistingRoute(href), `unexpected link target: ${href}`).toBe(true);
    }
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

  it("discloses that the data is synthetic in the hero and the preview", () => {
    render(<LandingPage />);
    expect(screen.getByText(/Every IPO STAT figure in this prototype is synthetic demo\s+data/)).toBeInTheDocument();
    expect(screen.getByText(/Interface preview using synthetic demo data/)).toBeInTheDocument();
  });

  it("shows the preview's values from the fixtures, with the unobserved QIB category labelled, not zero", () => {
    render(<LandingPage />);
    const preview = screen.getByRole("figure");
    expect(within(preview).getByText("₹210 – ₹222")).toBeInTheDocument();
    expect(within(preview).getByText("65 shares")).toBeInTheDocument();
    expect(within(preview).getByText("2.3×")).toBeInTheDocument();
    const qibRow = within(preview).getByText("QIB").closest("li")!;
    expect(qibRow).toHaveTextContent("Not yet available");
    // Latest *available* GMP is ₹18.00; the later observation has no value.
    expect(within(preview).getByText(/Latest available/)).toHaveTextContent("Latest available ₹18.00");
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = render(<LandingPage />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
