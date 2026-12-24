import { render, screen, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ResearchClient } from "@/lib/research/client";
import { fixtureFiling, fixtureFilings, stubClient } from "@/test-support/researchFixtures";

let client: ResearchClient & { requests: unknown[] };
vi.mock("@/lib/research/client", () => ({ researchClient: () => client }));
const { default: FilingsPage } = await import("./page");
const render_ = async (raw: Record<string, string> = {}) => render(await FilingsPage({ searchParams: Promise.resolve(raw) }));

beforeEach(() => {
  client = stubClient({ filings: fixtureFilings() });
});

describe("Official filings page", () => {
  it("lists filings with date, type and official link; only companies with an IPO record link to it", async () => {
    client = stubClient({
      filings: fixtureFilings([
        fixtureFiling(),
        fixtureFiling({ company: "Fixture Bravo Test Ltd", ipoId: null, type: "drhp", url: "https://www.sebi.gov.in/filings/public-issues/nov-2026/b_2.html" }),
      ]),
    });
    await render_();
    const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1);
    expect(within(rows[0]!).getByRole("link", { name: "Fixture Alpha Test Ltd" })).toHaveAttribute("href", "/ipos/ipo_aaaaaaaaaaaaaaaaaaaa");
    expect(rows[0]).toHaveTextContent("16 Nov 2026");
    expect(rows[1]).toHaveTextContent("Draft red herring prospectus");
    expect(within(rows[1]!).queryByRole("link", { name: "Fixture Bravo Test Ltd" })).not.toBeInTheDocument();
    expect(screen.getByText(/does not mean an offer has been approved or scheduled/)).toBeInTheDocument();
  });

  it("passes only valid filters to the API", async () => {
    await render_({ stage: "rhp", page: "2" });
    await render_({ stage: "anything", page: "-1" });
    expect(client.requests).toEqual([{ filings: { stage: "rhp", page: 2, pageSize: 25 } }, { filings: { page: 1, pageSize: 25 } }]);
  });

  it.each(["not-connected", "provider-not-configured", "unavailable", "invalid-response"] as const)("%s: shows an honest state and no rows", async (failure) => {
    client = stubClient({ filings: failure });
    await render_();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = await render_();
    expect(await axe(container)).toHaveNoViolations();
  });
});
