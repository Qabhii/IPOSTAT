import Link from "next/link";
import { PeopleIcon, SearchIcon, TrendIcon } from "./icons";

type Feature = {
  title: string;
  body: string;
  Icon: (p: { className?: string }) => React.ReactElement;
  href: string;
  linkLabel: string;
};

/** Product capabilities that exist today, each linking to where it is. */
const FEATURES: Feature[] = [
  {
    title: "IPO Explorer",
    body: "Browse Mainboard and SME IPOs with filters, search and sorting.",
    Icon: SearchIcon,
    href: "/ipos",
    linkLabel: "Open explorer",
  },
  {
    title: "GMP History",
    body: "Follow unofficial grey-market premium readings over time, gaps included, on each IPO's page.",
    Icon: TrendIcon,
    href: "/ipos",
    linkLabel: "Choose an IPO",
  },
  {
    title: "Subscription Analysis",
    body: "See subscription by investor category, exactly as the exchanges publish it.",
    Icon: PeopleIcon,
    href: "/ipos",
    linkLabel: "Choose an IPO",
  },
];

export function FeatureGrid() {
  return (
    <section aria-labelledby="features-heading" className="bg-paper-50">
      <div className="mx-auto grid max-w-page gap-10 px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-xl">
          <h2 id="features-heading" className="font-display text-3xl font-semibold leading-tight text-ink-950">
            A focused IPO research suite for careful investors
          </h2>
          <span aria-hidden="true" className="mt-5 block h-0.5 w-14 bg-brand-500" />
        </div>

        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <li
              key={feature.title}
              className="flex flex-col rounded-lg border border-paper-300 bg-white p-5 shadow-sm"
            >
              <span className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-md bg-brand-50 text-brand-700">
                <feature.Icon className="h-5 w-5" />
              </span>
              <h3 className="font-semibold text-ink-950">{feature.title}</h3>
              <p className="mt-1 flex-1 text-sm leading-relaxed text-ink-600">{feature.body}</p>
              <div className="mt-4">
                <Link
                  href={feature.href}
                  className="inline-flex min-h-10 items-center gap-1 rounded-sm text-sm font-semibold text-brand-700 hover:text-brand-800 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
                >
                  {feature.linkLabel}
                  <span className="sr-only">: {feature.title}</span> <span aria-hidden="true">→</span>
                </Link>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
