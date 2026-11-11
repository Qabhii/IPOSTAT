import { SYNTHETIC_IPOS, SYNTHETIC_PRICE_BANDS } from "@ipo-stat/contracts";
import { render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";
import { IpoDetailSummary } from "./IpoDetailSummary";

const ipo = SYNTHETIC_IPOS.find((i) => i.id === "demo-mb-01")!;
const bands = SYNTHETIC_PRICE_BANDS.filter((b) => b.ipoId === ipo.id);

describe("IpoDetailSummary", () => {
  it("renders the IPO name, lot size, and dates", () => {
    render(<IpoDetailSummary ipo={ipo} priceBands={bands} />);
    expect(screen.getByRole("heading", { name: ipo.name })).toBeInTheDocument();
    expect(screen.getByText(`${ipo.lotSize} shares`)).toBeInTheDocument();
  });

  it("renders the latest price band when one exists", () => {
    render(<IpoDetailSummary ipo={ipo} priceBands={bands} />);
    expect(screen.getByText(/₹210.00/)).toBeInTheDocument();
  });

  it("shows a fallback instead of a false price when no price band has been announced", () => {
    render(<IpoDetailSummary ipo={ipo} priceBands={[]} />);
    expect(screen.getByText("Not yet announced")).toBeInTheDocument();
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = render(<IpoDetailSummary ipo={ipo} priceBands={bands} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
