import Link from "next/link";
import { Wordmark } from "./brand/Wordmark";

const linkClass =
  "inline-flex min-h-6 items-center rounded-sm text-paper-50 underline-offset-4 hover:text-brand-300 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-400";

/**
 * Site footer. Only routes that exist are links. No social accounts,
 * registrations or regulatory status are shown because none exist (A05
 * exclusions); the disclaimer states where data comes from and what IPO STAT
 * is not.
 */
export function SiteFooter() {
  return (
    <footer className="bg-ink-950 text-ink-300">
      <div className="mx-auto grid max-w-page gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr] lg:px-8">
        <div className="space-y-3">
          <Wordmark />
          <p className="max-w-sm text-sm leading-relaxed">
            IPO research for Indian Mainboard and SME offerings: dates, price bands, issue
            terms and offer documents in one place.
          </p>
        </div>

        <nav aria-label="Footer" className="space-y-3 text-sm">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-200">Explore</h2>
          <ul className="space-y-2">
            <li>
              <Link href="/" className={linkClass}>
                Home
              </Link>
            </li>
            <li>
              <Link href="/ipos" className={linkClass}>
                IPO Explorer
              </Link>
            </li>
            <li>
              <Link href="/ipos/filings" className={linkClass}>
                Official filings
              </Link>
            </li>
          </ul>
        </nav>

        <div className="space-y-3 text-sm">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-200">Planned</h2>
          <p>Research notes, screeners, watchlists, dashboards and accounts are planned and not yet available.</p>
        </div>

      </div>

      <div className="border-t border-ink-800">
        <p className="mx-auto max-w-page px-4 py-6 text-xs leading-relaxed sm:px-6 lg:px-8">
          <strong className="font-semibold text-paper-50">Data and disclaimer.</strong> IPO figures are
          read from the official documents named beside them, and a figure those documents do not state
          is shown as missing. IPO STAT is not affiliated with SEBI or any exchange. Nothing here is investment advice, a recommendation, or an
          offer to buy or sell securities. IPO STAT does not process IPO applications, payments, loans
          or accounts.
        </p>
      </div>
    </footer>
  );
}
