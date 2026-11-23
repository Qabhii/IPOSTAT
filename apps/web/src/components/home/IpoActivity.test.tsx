import { render, screen, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ResearchClient } from "@/lib/research/client";
import { fixtureCatalogue, fixtureIpo, stubClient } from "@/test-support/researchFixtures";

let client: ResearchClient & { requests: unknown[] };
vi.mock("@/lib/research/client", () => ({ researchClient: () => client }));
const { IpoActivity } = await import("./IpoActivity");

beforeEach(() => {
  client = stubClient({ catalogue: fixtureCatalogue([fixtureIpo({ status: "closed" })]) });
});

describe("IpoActivity", () => {
  it("shows the four lifecycle panels from the research API", async () => {
    render(await IpoActivity());
    for (const title of ["Open now", "Opening soon", "Recently closed", "Recently listed"]) {
      expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
    }
    expect(client.requests).toHaveLength(4);
  });

  it("labels an unconfirmed listing date as expected", async () => {
    render(await IpoActivity());
    const closed = screen.getByRole("heading", { name: "Recently closed" }).closest("section")!;
    expect(within(closed).getByText("(expected)")).toBeInTheDocument();
  });

  it("keeps each panel with a short honest state and no figures, without data", async () => {
    client = stubClient({ catalogue: "unavailable" });
    const { container } = render(await IpoActivity());
    expect(screen.getAllByRole("status")).toHaveLength(4);
    expect(container.textContent).not.toMatch(/₹\d/);
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = render(await IpoActivity());
    expect(await axe(container)).toHaveNoViolations();
  });
});
