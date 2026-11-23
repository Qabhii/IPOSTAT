import Link from "next/link";
import { Wordmark } from "./brand/Wordmark";

const linkClass =
  "inline-flex min-h-6 items-center rounded-sm text-paper-50 underline-offset-4 hover:text-brand-300 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-400";

/**
 * Site footer. Only routes that exist are links. No social accounts,
 * registrations or regulatory status are shown because none exist (A05
 * exclusions); the disclaimer states what the prototype is and is not.
 */
export function SiteFooter() {
  return (
    <footer className="bg-ink-950 text-ink-300">
      <div className="mx-auto grid max-w-page gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr] lg:px-8">
        <div className="space-y-3">
          <Wordmark />
          <p className="max-w-sm text-sm leading-relaxed">
            An IPO research prototype for Indian Mainboard and SME offerings: price bands,
            subscription data and GMP history in one place.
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
              <Link href="/ipos/demo-mb-01" className={linkClass}>
                Research demo
              </Link>
            </li>
          </ul>
        </nav>

        <div className="space-y-3 text-sm">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-200">Coming later</h2>
          <p>Screeners, watchlists, dashboards and accounts are planned and not yet available.</p>
        </div>
      </div>

      <div className="border-t border-ink-800">
        <p className="mx-auto max-w-page px-4 py-6 text-xs leading-relaxed sm:px-6 lg:px-8">
          <strong className="font-semibold text-paper-50">Synthetic data only.</strong> Every company,
          price, subscription figure and GMP value produced by IPO STAT is invented for product
          evaluation. A panel labelled third-party (the IPO Guru GMP widget, enabled for local
          development only) shows its named provider&rsquo;s unofficial data unchanged.
          Nothing here is investment advice, a recommendation, or an offer to buy or sell securities.
          This prototype does not process IPO applications, payments, loans or accounts.
        </p>
      </div>
    </footer>
  );
}
