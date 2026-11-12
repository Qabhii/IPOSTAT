import { render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";
import { EMPTY_STATE_TONES } from "./DataStates";
import { TREND_CHART_TONES, TrendChart } from "./TrendChart";

describe("TrendChart", () => {
  it("renders an accessible svg with title and description", () => {
    render(
      <TrendChart
        title="GMP history"
        description="Synthetic GMP observations over time"
        points={[
          { label: "Day 1", value: 10 },
          { label: "Day 2", value: 15 },
        ]}
      />,
    );
    expect(screen.getByRole("img", { name: "GMP history" })).toBeInTheDocument();
  });

  it("falls back to a text message when every point is unavailable, instead of an empty chart", () => {
    render(
      <TrendChart
        title="GMP history"
        description="Synthetic GMP observations over time"
        points={[{ label: "Day 1", value: null }]}
      />,
    );
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByText(/No synthetic data points are available/)).toBeInTheDocument();
  });

  it("does not crash and still renders available points when some points are unavailable", () => {
    render(
      <TrendChart
        title="GMP history"
        description="Synthetic GMP observations over time"
        points={[
          { label: "Day 1", value: 10 },
          { label: "Day 2", value: null },
          { label: "Day 3", value: 20 },
        ]}
      />,
    );
    expect(screen.getByRole("img", { name: "GMP history" })).toBeInTheDocument();
  });

  it("treats a non-finite value as a gap, not a crash or a corrupted scale (M2 additional correction 3)", () => {
    render(
      <TrendChart
        title="GMP history"
        description="Synthetic GMP observations over time"
        points={[
          { label: "Day 1", value: 10 },
          { label: "Day 2", value: NaN },
          { label: "Day 3", value: Infinity },
          { label: "Day 4", value: 20 },
        ]}
      />,
    );
    // Still renders a valid chart using only the two genuinely finite points.
    const svg = screen.getByRole("img", { name: "GMP history" });
    expect(svg).toBeInTheDocument();
    const circles = svg.querySelectorAll("circle");
    expect(circles).toHaveLength(2);
    for (const circle of circles) {
      expect(circle.getAttribute("cx")).not.toBe("NaN");
      expect(circle.getAttribute("cy")).not.toBe("NaN");
    }
  });

  it("falls back to the empty-state text when every point is non-finite, not just null", () => {
    render(
      <TrendChart
        title="GMP history"
        description="Synthetic GMP observations over time"
        points={[{ label: "Day 1", value: NaN }]}
      />,
    );
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByText(/No synthetic data points are available/)).toBeInTheDocument();
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = render(
      <TrendChart
        title="GMP history"
        description="Synthetic GMP observations over time"
        points={[
          { label: "Day 1", value: 10 },
          { label: "Day 2", value: 15 },
        ]}
      />,
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it("draws a dashed gap marker for an unavailable point, never a circle or a zero-value line", () => {
    const { container } = render(
      <TrendChart
        title="GMP history"
        description="Synthetic GMP observations over time"
        points={[
          { label: "Day 1", value: 10 },
          { label: "Day 2", value: null },
          { label: "Day 3", value: 20 },
        ]}
      />,
    );
    expect(container.querySelectorAll("circle")).toHaveLength(2);
    const gapMarkers = container.querySelectorAll('line[stroke-dasharray="3 3"]');
    expect(gapMarkers).toHaveLength(1);
    expect(gapMarkers[0]?.textContent).toContain("unavailable");
  });

  it("labels the value axis with formatted max/min and the first/last x labels", () => {
    const { container } = render(
      <TrendChart
        title="GMP history"
        description="Synthetic GMP observations over time"
        points={[
          { label: "2026-11-01T12:00:00+05:30", value: 10 },
          { label: "2026-11-05T12:00:00+05:30", value: 30 },
        ]}
        valueFormatter={(v) => `₹${v}`}
        labelFormatter={(l) => l.slice(0, 10)}
      />,
    );
    const texts = [...container.querySelectorAll("[data-axis-label]")].map((t) => t.textContent);
    expect(texts).toContain("₹30");
    expect(texts).toContain("₹10");
    expect(texts).toContain("2026-11-01");
    expect(texts).toContain("2026-11-05");
  });

  it("only ever passes observed values to valueFormatter, never a derived midpoint", () => {
    const received: number[] = [];
    const strictFormatter = (v: number) => {
      // Mirrors formatPaiseAsInr, which rejects non-integer paise.
      if (!Number.isInteger(v)) throw new RangeError(`non-integer ${v}`);
      received.push(v);
      return String(v);
    };
    // Midpoint of 1001 and 2000 is 1500.5 — must not reach the formatter.
    expect(() =>
      render(
        <TrendChart
          title="t"
          description="d"
          points={[
            { label: "a", value: 1001 },
            { label: "b", value: 2000 },
          ]}
          valueFormatter={strictFormatter}
        />,
      ),
    ).not.toThrow();
    expect(received.every((v) => v === 1001 || v === 2000)).toBe(true);
  });

  it("renders axis labels as aria-hidden HTML outside the SVG, so they keep a fixed size at any chart width", () => {
    const { container } = render(
      <TrendChart
        title="t"
        description="d"
        points={[
          { label: "a", value: 10 },
          { label: "b", value: 20 },
        ]}
      />,
    );
    expect(container.querySelectorAll("svg text")).toHaveLength(0);
    const labels = container.querySelectorAll("[data-axis-label]");
    expect(labels.length).toBe(4);
    for (const label of labels) {
      expect(label.closest("[aria-hidden='true']")).not.toBeNull();
    }
  });

  describe("dark tone (Codex redesign review, finding 1)", () => {
    it("draws the missing-observation marker with the dark gap token, not the old ink-500", () => {
      const { container } = render(
        <TrendChart
          title="t"
          description="d"
          tone="dark"
          points={[
            { label: "Day 1", value: 10 },
            { label: "Day 2", value: null },
            { label: "Day 3", value: 20 },
          ]}
        />,
      );
      const gap = container.querySelector('line[stroke-dasharray="3 3"]');
      expect(gap?.getAttribute("class")).toBe(TREND_CHART_TONES.dark.gap);
      expect(gap?.getAttribute("class")).not.toContain("ink-500");
      // The values themselves are untouched: two plotted points, one gap.
      expect(container.querySelectorAll("circle")).toHaveLength(2);
    });

    it.each([
      ["an empty dataset", []],
      ["an all-unavailable dataset", [{ label: "Day 1", value: null }, { label: "Day 2", value: null }]],
    ])("renders %s as dark-tone empty text, not the light-surface colour", (_name, points) => {
      render(<TrendChart title="t" description="d" tone="dark" points={points} />);
      const status = screen.getByRole("status");
      expect(status).toHaveTextContent(/No synthetic data points are available/);
      expect(status.className).toContain(EMPTY_STATE_TONES.dark);
      expect(status.className).not.toContain("text-ink-600");
    });

    it.each([
      ["an empty dataset", []],
      ["an all-unavailable dataset", [{ label: "Day 1", value: null }]],
    ])("keeps the light-tone empty text for %s by default", (_name, points) => {
      render(<TrendChart title="t" description="d" points={points} />);
      expect(screen.getByRole("status").className).toContain(EMPTY_STATE_TONES.light);
    });
  });

  it("applies token colour classes for each tone instead of hard-coded colours", () => {
    const points = [
      { label: "Day 1", value: 10 },
      { label: "Day 2", value: 15 },
    ];
    const { container, rerender } = render(
      <TrendChart title="t" description="d" points={points} tone="dark" />,
    );
    expect(container.querySelector("polyline")?.getAttribute("class")).toContain("text-brand-400");
    expect(container.querySelector("polyline")?.getAttribute("stroke")).toBe("currentColor");

    rerender(<TrendChart title="t" description="d" points={points} />);
    expect(container.querySelector("polyline")?.getAttribute("class")).toContain("text-brand-700");
  });
});
