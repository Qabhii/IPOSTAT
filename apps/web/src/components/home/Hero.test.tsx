import { render, screen, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ResearchClient } from "@/lib/research/client";
import { fixtureCatalogue, fixtureDetail, stubClient } from "@/test-support/researchFixtures";

let client: ResearchClient & { requests: unknown[] };
vi.mock("@/lib/research/client", () => ({ researchClient: () => client }));
const { Hero } = await import("./Hero");

beforeEach(() => {
  client = stubClient({ catalogue: fixtureCatalogue(), detail: fixtureDetail() });
});

describe("Hero research preview", () => {
  it("previews a real IPO record in the research layout, linked to its page", async () => {
    render(await Hero());
    const preview = screen.getByRole("figure");
    expect(within(preview).getByRole("heading", { name: "Fixture Alpha Test Ltd" })).toBeInTheDocument();
    expect(within(preview).getByText("₹140 – ₹148")).toBeInTheDocument();
    expect(within(preview).getByText("101 shares")).toBeInTheDocument();
    expect(within(preview).getByText("Not published")).toBeInTheDocument(); // blank RETAIL, never 0×
    expect(within(preview).getByRole("heading", { name: "Official documents" })).toBeInTheDocument();
    expect(within(preview).getByText("Red herring prospectus")).toBeInTheDocument();
    expect(within(preview).getByRole("link", { name: /Open full research/ })).toHaveAttribute("href", "/ipos/ipo_aaaaaaaaaaaaaaaaaaaa");
    expect(within(preview).getByText(/Source: Offer documents filed with SEBI/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /View IPO Research/ })).toHaveAttribute("href", "/ipos/ipo_aaaaaaaaaaaaaaaaaaaa");
  });

  it("keeps the preview frame with a one-line state, and no figures, when data is unavailable", async () => {
    client = stubClient({ catalogue: "provider-not-configured" });
    const { container } = render(await Hero());
    const preview = screen.getByRole("figure");
    expect(within(preview).getByRole("status")).toHaveTextContent(/appears here once the data source is connected/);
    expect(container.textContent).not.toMatch(/₹\d|\d×/);
    expect(screen.queryByRole("link", { name: /View IPO Research/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Explore IPOs/ })).toHaveAttribute("href", "/ipos");
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = render(await Hero());
    expect(await axe(container)).toHaveNoViolations();
  });
});
