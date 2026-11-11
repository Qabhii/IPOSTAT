import Link from "next/link";

const UPCOMING_SECTIONS = [
  "IPO explorer",
  "Dashboard",
  "Screeners",
  "Watchlist",
  "Sign in",
] as const;

/**
 * Milestone 1 scope: only "Home" is a real route. The remaining sections are
 * listed as upcoming (disabled) so the nav communicates the planned
 * structure without linking to pages that do not exist yet.
 *
 * The upcoming-sections list is hidden below `sm` and replaced by a compact
 * notice, so it cannot force horizontal overflow on narrow (mobile)
 * viewports. Remediation for Milestone 1 Finding 4.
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
        <ul className="hidden items-center gap-4 text-sm text-slate-600 sm:flex">
          {UPCOMING_SECTIONS.map((label) => (
            <li key={label} title="Not available yet">
              {label}
              <span className="sr-only"> (coming soon)</span>
            </li>
          ))}
        </ul>
        <p className="w-full text-xs text-slate-600 sm:hidden">
          More sections coming soon.
        </p>
      </nav>
    </header>
  );
}
