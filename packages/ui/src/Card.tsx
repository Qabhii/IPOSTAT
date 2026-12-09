import type { ReactNode } from "react";

export interface CardProps {
  children: ReactNode;
  className?: string;
}

export function Card({ children, className = "" }: CardProps) {
  return (
    <div
      className={`rounded-lg border border-paper-300 bg-white p-4 shadow-sm ${className}`}
    >
      {children}
    </div>
  );
}
