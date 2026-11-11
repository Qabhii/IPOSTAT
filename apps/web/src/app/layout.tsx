import type { Metadata } from "next";
// Self-hosted variable fonts (Fontsource, SIL OFL 1.1), bundled at build
// time — no runtime or build-time request to a third-party font service.
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/source-serif-4/wght.css";
import "@fontsource-variable/source-serif-4/wght-italic.css";
import { NavBar } from "@/components/NavBar";
import "./globals.css";

export const metadata: Metadata = {
  title: "IPO STAT (prototype)",
  description:
    "Synthetic-data prototype for Indian IPO and listed-stock research. No real financial data, accounts, or market feeds are present.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <NavBar />
        <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
