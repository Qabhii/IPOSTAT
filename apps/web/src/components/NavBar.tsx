import Link from "next/link";

const UPCOMING_SECTIONS = ["Dashboard", "Screeners", "Watchlist", "Sign in"] as const;

/**
 * Milestone 2: "IPO Explorer" is now a real route and is activated here
 * (the only Milestone 1 file this milestone modifies, and only for this
 * one link, per the owner's explicit authorization). It is always visible,
 * including on mobile, since it's real navigation now. The remaining
 * sections stay listed as upcoming (disabled) exactly as in Milestone 1 —
 * hidden below `sm` and replaced by the same compact notice, so mobile
 * layout and accessibility behavior are otherwise unchanged.
 */
export function NavBar() {
  return (
    <header className="border-b border-slate-200 bg-white">
      <nav
        aria-label="Primary"
        className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3"
      >
        <Link
          href="/"
          className="rounded-sm text-base font-semibold text-brand-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
        >
          IPO STAT
          <span className="ml-2 align-middle text-xs font-normal text-slate-600">
            prototype
          </span>
        </Link>
        <div className="flex items-center gap-4">
          <Link
            href="/ipos"
            className="rounded-sm text-sm font-medium text-brand-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
          >
            IPO Explorer
          </Link>
          <ul className="hidden items-center gap-4 text-sm text-slate-600 sm:flex">
            {UPCOMING_SECTIONS.map((label) => (
              <li key={label} title="Not available yet">
                {label}
                <span className="sr-only"> (coming soon)</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="w-full text-xs text-slate-600 sm:hidden">
          More sections coming soon.
        </p>
      </nav>
    </header>
  );
}
