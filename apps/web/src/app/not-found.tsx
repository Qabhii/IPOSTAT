import Link from "next/link";
import { PageContainer } from "@/components/PageContainer";

export default function NotFound() {
  return (
    <PageContainer>
      <div className="space-y-4 rounded-lg border border-paper-300 bg-white p-6 shadow-sm">
        <h1 className="font-display text-2xl font-semibold text-ink-950">Page not found</h1>
        <p className="text-sm text-ink-600">The page you were looking for does not exist on IPO STAT.</p>
        <Link href="/ipos" className="inline-flex min-h-6 items-center text-sm font-medium text-brand-800 underline">
          Go to the IPO Explorer
        </Link>
      </div>
    </PageContainer>
  );
}
