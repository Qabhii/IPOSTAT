"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  buildIpoGuruGmpEmbed,
  IPO_GURU_DISCLAIMER_URL,
  IPO_GURU_HOME,
  readIpoGuruResize,
  type IpoGuruGmpOptions,
} from "./ipoGuruWidget";

/**
 * Provider-hosted IPO Guru GMP widget (Approval A07, local development only).
 *
 * Isolation: the provider page runs in a sandboxed cross-origin iframe with
 * no `allow-same-origin`, so it gets an opaque origin — no cookies or storage
 * on either side, no access to IPO STAT's DOM. `allow-popups` (and escaping
 * the sandbox for them) is kept because the widget's links, including its
 * "Data by IPO Guru" credit, open in a new tab.
 *
 * States: `disabled` (release gate off), `loading` (frame not loaded yet),
 * `ready`, and `unavailable` (no load within `timeoutMs` of the frame coming
 * into view, or the browser is offline). A cross-origin frame cannot report
 * an HTTP error to the parent, so a provider error page that does load is
 * shown as the provider rendered it; the timeout covers network failure.
 * IPO STAT never reads or stores the figures inside the frame.
 *
 * Sizing follows the provider's loader protocol (see ipoGuruWidget.ts): the
 * frame starts at the builder's iframe-mode height (scrollable), and once the
 * provider reports its content height from that exact frame window, the frame
 * grows to fit so the "Data by IPO Guru" credit is never cropped.
 */

type WidgetState = "loading" | "ready" | "unavailable";

export interface IPOGuruGMPWidgetProps extends IpoGuruGmpOptions {
  /** Release gate, decided server-side by `isIpoGuruWidgetEnabled`. */
  enabled: boolean;
  /** How long to wait for the frame once it is in view. */
  timeoutMs?: number;
}

const SANDBOX = "allow-scripts allow-popups allow-popups-to-escape-sandbox";

export function IPOGuruGMPWidget({
  enabled,
  timeoutMs = 15_000,
  ...options
}: IPOGuruGMPWidgetProps) {
  // useId is stable across server render and hydration; keep [a-z0-9] only.
  const reactId = useId();
  const frameId = `w${reactId.toLowerCase().replace(/[^a-z0-9]/g, "")}`.slice(0, 32);
  const embed = buildIpoGuruGmpEmbed(options, frameId);
  const [state, setState] = useState<WidgetState>("loading");
  // The frame is created only after hydration. A server-rendered iframe can
  // finish loading (and post its height) before React attaches `onLoad` and
  // the message listener, which would leave it stuck at "loading" and then
  // wrongly reported as unavailable.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const [attempt, setAttempt] = useState(0);
  const [fittedHeight, setFittedHeight] = useState<number | null>(null);
  const frameBox = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (!enabled) return;
    setFittedHeight(null);
    const onMessage = (event: MessageEvent) => {
      // Only the window inside this exact frame may resize it.
      if (!frame.current || event.source !== frame.current.contentWindow) return;
      const height = readIpoGuruResize(event.data, frameId);
      if (height !== null) setFittedHeight(height);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [enabled, attempt, frameId]);

  useEffect(() => {
    if (!enabled) return;
    setState("loading");
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setState("unavailable");
      return;
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    const startTimer = () => {
      if (timer === undefined) {
        timer = setTimeout(
          () => setState((current) => (current === "ready" ? current : "unavailable")),
          timeoutMs,
        );
      }
    };

    // The frame is lazy-loaded, so only start counting once it is near view.
    let observer: IntersectionObserver | undefined;
    const box = frameBox.current;
    if (box && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          startTimer();
          observer?.disconnect();
        }
      });
      observer.observe(box);
    } else {
      startTimer();
    }

    return () => {
      observer?.disconnect();
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [enabled, attempt, timeoutMs]);

  if (!enabled) {
    return (
      <div role="status" className="rounded-md border border-paper-300 bg-paper-50 p-4 text-sm text-ink-600">
        The live IPO Guru GMP widget is turned off in this build. It is enabled for local
        development only until the owner approves a release.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {state === "unavailable" ? (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <p>
            The IPO Guru GMP widget is unavailable right now. IPO STAT does not show substitute or
            cached GMP figures in its place.
          </p>
          <div className="mt-2 flex flex-wrap gap-4">
            <button
              type="button"
              onClick={() => setAttempt((n) => n + 1)}
              className="inline-flex min-h-6 items-center font-medium text-red-900 underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-800"
            >
              Try again
            </button>
            <a
              href={`${IPO_GURU_HOME}/live-ipo-gmp`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-6 items-center font-medium text-red-900 underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-800"
            >
              Open IPO Guru<span className="sr-only"> (opens in a new tab)</span>
            </a>
          </div>
        </div>
      ) : null}

      <div
        ref={frameBox}
        className="relative w-full max-w-[480px]"
        style={{ height: fittedHeight ?? embed.heightPx }}
      >
        {state === "loading" ? (
          <div
            role="status"
            aria-live="polite"
            className="absolute inset-0 flex items-center justify-center rounded-md border border-paper-200 bg-paper-50 text-sm text-ink-600"
          >
            Loading live GMP from IPO Guru…
          </div>
        ) : null}
        {hydrated ? (
          <iframe
            key={attempt}
            ref={frame}
            src={embed.src}
            title={embed.title}
            loading="lazy"
            sandbox={SANDBOX}
            referrerPolicy="strict-origin-when-cross-origin"
            scrolling={fittedHeight === null ? "auto" : "no"}
            onLoad={() => setState("ready")}
            className={`h-full w-full border-0 ${state === "loading" ? "opacity-0" : "opacity-100"}`}
          />
        ) : null}
      </div>

      <p className="text-xs leading-relaxed text-ink-600">
        Widget and data by{" "}
        <a
          href={IPO_GURU_HOME}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-6 items-center font-medium text-brand-800 underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
        >
          IPO Guru<span className="sr-only"> (opens in a new tab)</span>
        </a>
        , shown unchanged. GMP is unofficial and unregulated, is not published by any exchange or
        regulator, and does not predict or guarantee a listing price or listing gain. It is not
        investment advice. See the provider&rsquo;s{" "}
        <a
          href={IPO_GURU_DISCLAIMER_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-6 items-center font-medium text-brand-800 underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
        >
          disclaimer<span className="sr-only"> (opens in a new tab)</span>
        </a>
        .
      </p>
    </div>
  );
}
