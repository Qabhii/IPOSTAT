"use client";

import Link from "next/link";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { Wordmark } from "./brand/Wordmark";

/**
 * Sections that don't exist yet. They are listed so the header shows the
 * planned product structure, but rendered as plain text with a "Planned" tag —
 * never as links or buttons — so nothing unavailable appears to work.
 * "Sign in" is here for the same reason: no accounts exist (A05 exclusions).
 */
const UPCOMING_SECTIONS = ["Research", "Screeners", "Watchlist", "Dashboard", "Sign in"] as const;

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-400";

export function NavBar() {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);

  // Escape closes the mobile list and returns focus to its toggle.
  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape" && open) {
      setOpen(false);
      toggleRef.current?.focus();
    }
  }

  return (
    <header className="border-b border-ink-800 bg-ink-950 text-paper-50">
      <nav
        aria-label="Primary"
        onKeyDown={onKeyDown}
        className="mx-auto flex max-w-page flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2 sm:px-6 lg:px-8"
      >
        <Link href="/" className={`inline-flex min-h-11 items-center rounded-sm ${focusRing}`}>
          <Wordmark />
        </Link>

        <Link
          href="/ipos"
          className={`ml-auto inline-flex min-h-11 items-center rounded-sm text-sm font-medium text-paper-50 underline-offset-4 hover:text-brand-300 hover:underline lg:ml-6 ${focusRing}`}
        >
          IPO Explorer
        </Link>

        <button
          ref={toggleRef}
          type="button"
          aria-expanded={open}
          aria-controls={menuId}
          onClick={() => setOpen((value) => !value)}
          className={`inline-flex min-h-11 items-center gap-1 rounded-md border border-ink-700 px-3 text-sm font-medium text-ink-200 hover:border-ink-500 lg:hidden ${focusRing}`}
        >
          More
          <span className="sr-only"> planned sections</span>
          <svg aria-hidden="true" viewBox="0 0 12 12" className={`h-3 w-3 transition-transform ${open ? "rotate-180" : ""}`}>
            <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </button>

        <ul
          id={menuId}
          className={`${open ? "flex" : "hidden"} w-full flex-col gap-1 border-t border-ink-800 pb-2 pt-2 text-sm lg:flex lg:w-auto lg:flex-1 lg:flex-row lg:items-center lg:gap-6 lg:border-0 lg:p-0`}
        >
          {UPCOMING_SECTIONS.map((label) => (
            <li
              key={label}
              title="Not available yet"
              className={`inline-flex min-h-11 items-center gap-2 text-ink-300 ${
                label === "Sign in"
                  ? "lg:ml-auto lg:rounded-md lg:border lg:border-dashed lg:border-ink-600 lg:px-4"
                  : ""
              }`}
            >
              <span>{label}</span>
              <span className="rounded-sm bg-ink-800 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-ink-200">
                Planned
              </span>
              <span className="sr-only"> (not available yet)</span>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
