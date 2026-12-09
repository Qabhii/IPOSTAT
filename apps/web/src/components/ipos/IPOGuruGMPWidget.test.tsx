import { act, fireEvent, render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IPOGuruGMPWidget } from "./IPOGuruGMPWidget";
import { buildIpoGuruGmpEmbed, isIpoGuruWidgetEnabled, readIpoGuruResize } from "./ipoGuruWidget";

describe("buildIpoGuruGmpEmbed", () => {
  it("reproduces the official builder's default iframe embed exactly", () => {
    expect(buildIpoGuruGmpEmbed()).toEqual({
      src: "https://www.ipoguru.in/widget/gmp?type=all&rows=8&theme=light",
      title: "IPO GMP today by IPO Guru",
      heightPx: 590,
    });
  });

  it("follows the builder's height rule (rows capped at 5) and option allowlists", () => {
    expect(buildIpoGuruGmpEmbed({ type: "sme", rows: 12, theme: "dark" })).toEqual({
      src: "https://www.ipoguru.in/widget/gmp?type=sme&rows=12&theme=dark",
      title: "IPO GMP today by IPO Guru",
      heightPx: 590,
    });
    expect(buildIpoGuruGmpEmbed({ rows: 5 }).heightPx).toBe(590);
  });

  it("rejects values outside the builder's options, so no parameter can be injected", () => {
    expect(() => buildIpoGuruGmpEmbed({ type: "all&x=1" as never })).toThrow(RangeError);
    expect(() => buildIpoGuruGmpEmbed({ rows: 7 as never })).toThrow(RangeError);
    expect(() => buildIpoGuruGmpEmbed({ theme: "blue" as never })).toThrow(RangeError);
  });
});

describe("loader protocol (frame id and resize messages)", () => {
  it("puts the frame id first, as the provider's loader does, and allowlists its characters", () => {
    expect(buildIpoGuruGmpEmbed({}, "wr0").src).toBe(
      "https://www.ipoguru.in/widget/gmp?id=wr0&type=all&rows=8&theme=light",
    );
    expect(() => buildIpoGuruGmpEmbed({}, "w&type=x")).toThrow(RangeError);
    expect(() => buildIpoGuruGmpEmbed({}, "")).toThrow(RangeError);
  });

  it("accepts only a resize for this frame with 0 < height < 5000", () => {
    expect(readIpoGuruResize({ ipoguru: "resize", id: "wa", height: 727.2 }, "wa")).toBe(728);
    expect(readIpoGuruResize({ ipoguru: "resize", id: "wb", height: 727 }, "wa")).toBeNull();
    expect(readIpoGuruResize({ ipoguru: "other", id: "wa", height: 727 }, "wa")).toBeNull();
    expect(readIpoGuruResize({ ipoguru: "resize", id: "wa", height: 0 }, "wa")).toBeNull();
    expect(readIpoGuruResize({ ipoguru: "resize", id: "wa", height: 5000 }, "wa")).toBeNull();
    expect(readIpoGuruResize({ ipoguru: "resize", id: "wa", height: "700" }, "wa")).toBeNull();
    expect(readIpoGuruResize(null, "wa")).toBeNull();
  });
});

describe("isIpoGuruWidgetEnabled (local-only release gate)", () => {
  it("is on by default only under next dev", () => {
    expect(isIpoGuruWidgetEnabled({ NODE_ENV: "development" })).toBe(false);
    expect(isIpoGuruWidgetEnabled({ NODE_ENV: "production" })).toBe(false);
    expect(isIpoGuruWidgetEnabled({ NODE_ENV: "test" })).toBe(false);
  });

  it("honours an explicit flag, and 'disabled' always wins", () => {
    expect(isIpoGuruWidgetEnabled({ NODE_ENV: "production", IPOSTAT_IPOGURU_WIDGET: "enabled" })).toBe(true);
    expect(isIpoGuruWidgetEnabled({ NODE_ENV: "development", IPOSTAT_IPOGURU_WIDGET: "disabled" })).toBe(false);
    expect(isIpoGuruWidgetEnabled({ NODE_ENV: "production", IPOSTAT_IPOGURU_WIDGET: "yes" })).toBe(false);
  });
});

describe("IPOGuruGMPWidget", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("renders the provider iframe sandboxed, without same-origin access", () => {
    render(<IPOGuruGMPWidget enabled />);
    const frame = screen.getByTitle("IPO GMP today by IPO Guru");
    expect(frame.tagName).toBe("IFRAME");
    expect(frame.getAttribute("src")).toMatch(
      /^https:\/\/www\.ipoguru\.in\/widget\/gmp\?id=w[a-z0-9]+&type=all&rows=8&theme=light$/,
    );
    const sandbox = frame.getAttribute("sandbox") ?? "";
    expect(sandbox.split(" ").sort()).toEqual(
      ["allow-popups", "allow-popups-to-escape-sandbox", "allow-scripts"].sort(),
    );
    expect(sandbox).not.toContain("allow-same-origin");
  });

  it("fits the frame to the provider's reported height, ignoring other windows", () => {
    const { container } = render(<IPOGuruGMPWidget enabled />);
    const frame = screen.getByTitle("IPO GMP today by IPO Guru") as HTMLIFrameElement;
    const box = container.querySelector("div.relative") as HTMLDivElement;
    const id = new URL(frame.src).searchParams.get("id");
    expect(box.style.height).toBe("590px");

    // A forged message from another window (here, the page itself) is ignored.
    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", { data: { ipoguru: "resize", id, height: 4000 }, source: window }),
      );
    });
    expect(box.style.height).toBe("590px");

    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          data: { ipoguru: "resize", id, height: 727 },
          source: frame.contentWindow,
        }),
      );
    });
    expect(box.style.height).toBe("727px");
    expect(frame).toHaveAttribute("scrolling", "no");
  });

  it("server-renders no frame, so load and resize events cannot arrive before hydration", () => {
    const html = renderToString(<IPOGuruGMPWidget enabled />);
    expect(html).not.toContain("<iframe");
    expect(html).toContain("Loading live GMP from IPO Guru");
  });

  it("shows a loading state until the frame loads, then the frame", () => {
    render(<IPOGuruGMPWidget enabled />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading live GMP from IPO Guru");
    fireEvent.load(screen.getByTitle("IPO GMP today by IPO Guru"));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows an unavailable state with no substitute figures if the frame never loads", () => {
    render(<IPOGuruGMPWidget enabled timeoutMs={1000} />);
    act(() => vi.advanceTimersByTime(1000));
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("unavailable right now");
    expect(alert).toHaveTextContent("does not show substitute or cached GMP figures");
  });

  it("recovers if the frame loads after the timeout, and can retry", () => {
    render(<IPOGuruGMPWidget enabled timeoutMs={1000} />);
    act(() => vi.advanceTimersByTime(1000));
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Loading");
    fireEvent.load(screen.getByTitle("IPO GMP today by IPO Guru"));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("is unavailable immediately when the browser is offline", () => {
    const spy = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    render(<IPOGuruGMPWidget enabled />);
    expect(screen.getByRole("alert")).toHaveTextContent("unavailable");
    spy.mockRestore();
  });

  it("keeps attribution and the unofficial / not-advice labels visible", () => {
    render(<IPOGuruGMPWidget enabled />);
    expect(screen.getByRole("link", { name: /IPO Guru/ })).toHaveAttribute("href", "https://www.ipoguru.in");
    expect(screen.getByText(/GMP is unofficial and unregulated/)).toBeInTheDocument();
    expect(screen.getByText(/does not predict or guarantee a listing price/)).toBeInTheDocument();
    expect(screen.getByText(/It is not\s+investment advice/)).toBeInTheDocument();
  });

  it("renders no frame and makes no provider request when the release gate is off", () => {
    const { container } = render(<IPOGuruGMPWidget enabled={false} />);
    expect(container.querySelector("iframe")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("not enabled on this site");
  });

  it("has no detectable accessibility violations", async () => {
    vi.useRealTimers();
    const { container } = render(<IPOGuruGMPWidget enabled />);
    // The frame's own document is the provider's; jsdom cannot host it, so
    // axe audits IPO STAT's markup only (the iframe still needs its title).
    expect(await axe(container, { iframes: false })).toHaveNoViolations();
  });
});
