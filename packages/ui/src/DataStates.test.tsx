import { render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";
import { EMPTY_STATE_TONES, EmptyState, ErrorState, LoadingState, StaleDataNotice } from "./DataStates";

describe("DataStates", () => {
  it("LoadingState announces itself politely", () => {
    render(<LoadingState label="Loading IPOs…" />);
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Loading IPOs…");
    expect(status).toHaveAttribute("aria-live", "polite");
  });

  it("EmptyState renders the given message", () => {
    render(<EmptyState message="No IPOs match these filters." />);
    expect(screen.getByText("No IPOs match these filters.")).toBeInTheDocument();
  });

  it("EmptyState uses the light text token by default and the dark one on navy surfaces", () => {
    const { rerender } = render(<EmptyState message="Nothing yet." />);
    expect(screen.getByRole("status").className).toContain(EMPTY_STATE_TONES.light);
    rerender(<EmptyState tone="dark" message="Nothing yet." />);
    expect(screen.getByRole("status").className).toContain(EMPTY_STATE_TONES.dark);
  });

  it("ErrorState uses an alert role so assistive tech announces it immediately", () => {
    render(<ErrorState message="Could not load IPO data." />);
    expect(screen.getByRole("alert")).toHaveTextContent("Could not load IPO data.");
  });

  it("StaleDataNotice shows the as-of time", () => {
    render(<StaleDataNotice asOf="2026-11-11T09:00:00+05:30" />);
    expect(screen.getByText(/2026-11-11T09:00:00\+05:30/)).toBeInTheDocument();
  });

  it("all four states have no detectable accessibility violations", async () => {
    const { container } = render(
      <div>
        <LoadingState />
        <EmptyState message="Nothing here yet." />
        <ErrorState message="Something went wrong." />
        <StaleDataNotice asOf="2026-11-11T09:00:00+05:30" />
      </div>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
