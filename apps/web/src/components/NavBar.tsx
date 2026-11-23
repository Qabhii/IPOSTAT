import Link from "next/link";
import { Wordmark } from "./brand/Wordmark";

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-400";

/**
 * Primary navigation. Only sections that exist are shown: unbuilt features
 * are not listed or advertised anywhere in the product.
 */
export function NavBar() {
  return (
    <header className="border-b border-ink-800 bg-ink-950 text-paper-50">
      <nav
        aria-label="Primary"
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
      </nav>
    </header>
  );
}
