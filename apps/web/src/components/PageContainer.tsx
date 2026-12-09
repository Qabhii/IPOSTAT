import type { ReactNode } from "react";

/** Standard page width and gutters for research pages. */
export function PageContainer({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-page px-4 py-10 sm:px-6 lg:px-8">{children}</div>;
}
