import { render, screen, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";
import { SiteFooter } from "./SiteFooter";

describe("SiteFooter", () => {
  it("links only to routes that exist", () => {
    render(<SiteFooter />);
    const hrefs = within(screen.getByRole("contentinfo"))
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"));
    expect(hrefs.sort()).toEqual(["/", "/ipos", "/ipos/filings"]);
  });

  it("states where data comes from, that there is no SEBI affiliation, and that nothing is investment advice", () => {
    render(<SiteFooter />);
    expect(screen.getByText(/read from the official documents named beside them/)).toBeInTheDocument();
    expect(screen.getByText(/not affiliated with SEBI or any exchange/)).toBeInTheDocument();
    expect(screen.queryByText(/Synthetic data only/)).not.toBeInTheDocument();
    expect(screen.getByText(/not investment advice|Nothing here is investment advice/i)).toBeInTheDocument();
  });

  it("makes no registration, regulatory or social-media claims", () => {
    const { container } = render(<SiteFooter />);
    const text = container.textContent ?? "";
    expect(text).not.toMatch(/SEBI[- ]registered|registered with|licensed by|regulated by/i);
    expect(container.querySelectorAll('a[href*="twitter"], a[href*="x.com"], a[href*="linkedin"], a[href*="youtube"]')).toHaveLength(0);
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = render(<SiteFooter />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
