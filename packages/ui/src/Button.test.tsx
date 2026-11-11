import { render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./Button";

describe("Button", () => {
  it("renders its label and responds to click", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Submit</Button>);
    const button = screen.getByRole("button", { name: "Submit" });
    button.click();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("disables correctly", () => {
    render(<Button disabled>Submit</Button>);
    expect(screen.getByRole("button", { name: "Submit" })).toBeDisabled();
  });

  it("has no detectable accessibility violations (primary and secondary)", async () => {
    const { container, rerender } = render(<Button variant="primary">Go</Button>);
    expect(await axe(container)).toHaveNoViolations();

    rerender(<Button variant="secondary">Go</Button>);
    expect(await axe(container)).toHaveNoViolations();
  });
});
