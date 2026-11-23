import type { Metadata } from "next";
// Self-hosted variable fonts (Fontsource, SIL OFL 1.1), bundled at build
// time — no runtime or build-time request to a third-party font service.
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/source-serif-4/wght.css";
import "@fontsource-variable/source-serif-4/wght-italic.css";
import { NavBar } from "@/components/NavBar";
import { SiteFooter } from "@/components/SiteFooter";
import "./globals.css";

const DESCRIPTION =
  "Research Indian Mainboard and SME IPOs: price bands, lot sizes, subscription by investor category and unofficial grey market premium, each with its source and last-updated time.";

export const metadata: Metadata = {
  title: { default: "IPO STAT — Indian IPO research", template: "%s | IPO STAT" },
  description: DESCRIPTION,
  applicationName: "IPO STAT",
  openGraph: { title: "IPO STAT — Indian IPO research", description: DESCRIPTION, siteName: "IPO STAT", type: "website" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col">
        <a
          href="#main"
          className="sr-only rounded-md bg-paper-50 px-4 py-2 text-sm font-medium text-ink-950 focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:outline focus:outline-2 focus:outline-brand-700"
        >
          Skip to main content
        </a>
        <NavBar />
        {/* Pages set their own width: the homepage uses full-bleed sections,
            research pages use PageContainer. */}
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
