import Link from "next/link";

const TABS = [
  { href: "/ipos", label: "All IPOs" },
  { href: "/ipos/filings", label: "Official filings" },
  { href: "/ipos/compare", label: "Compare" },
] as const;

export type ExplorerTab = (typeof TABS)[number]["href"];

/** IPO Explorer header band with its section tabs (real routes, not client state). */
export function ExplorerHeader({ active, title, intro }: { active: ExplorerTab; title: string; intro: string }) {
  return (
    <header className="bg-ink-950 text-paper-50">
      <div className="mx-auto max-w-page px-4 pt-10 sm:px-6 lg:px-8">
        <p className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-ink-200">
          <span aria-hidden="true" className="h-px w-10 bg-brand-400" />
          IPO Explorer · Mainboard &amp; SME
        </p>
        <h1 className="mt-4 font-display text-4xl font-semibold leading-tight">{title}</h1>
        <p className="mt-3 max-w-2xl text-ink-200">{intro}</p>
        <nav aria-label="IPO Explorer sections" className="mt-8">
          <ul className="flex gap-1 overflow-x-auto">
            {TABS.map((tab) => {
              const current = tab.href === active;
              return (
                <li key={tab.href}>
                  <Link
                    href={tab.href}
                    aria-current={current ? "page" : undefined}
                    className={`inline-flex min-h-11 items-center rounded-t-md px-4 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-400 ${
                      current ? "bg-paper-50 text-ink-950" : "text-ink-200 hover:bg-ink-800 hover:text-paper-50"
                    }`}
                  >
                    {tab.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </header>
  );
}
