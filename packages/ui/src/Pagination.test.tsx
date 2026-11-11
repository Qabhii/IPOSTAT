import { render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";
import { Pagination } from "./Pagination";

describe("Pagination", () => {
  it("renders both controls as links in the middle of the range", () => {
    render(<Pagination page={2} totalPages={5} buildHref={(p) => `/ipos?page=${p}`} />);
    expect(screen.getByRole("link", { name: "Previous" })).toHaveAttribute("href", "/ipos?page=1");
    expect(screen.getByRole("link", { name: "Next" })).toHaveAttribute("href", "/ipos?page=3");
    expect(screen.getByText("Page 2 of 5")).toBeInTheDocument();
  });

  it("disables Previous (no link) on the first page", () => {
    render(<Pagination page={1} totalPages={5} buildHref={(p) => `/ipos?page=${p}`} />);
    expect(screen.queryByRole("link", { name: "Previous" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Next" })).toBeInTheDocument();
  });

  it("disables Next (no link) on the last page", () => {
    render(<Pagination page={5} totalPages={5} buildHref={(p) => `/ipos?page=${p}`} />);
    expect(screen.queryByRole("link", { name: "Next" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Previous" })).toBeInTheDocument();
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = render(<Pagination page={1} totalPages={1} buildHref={(p) => `/ipos?page=${p}`} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
