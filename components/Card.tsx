import type { HTMLAttributes, ReactNode } from "react";

// Ported from the Stitch prototype's card-elevated component - the one card style used
// for every grouped block across every screen (form sections, fact summaries, escalation
// rows), so spacing and borders never drift screen to screen.
export function Card({
  className = "",
  children,
  tone = "neutral",
  ...rest
}: {
  className?: string;
  children: ReactNode;
  tone?: "neutral" | "warning";
} & HTMLAttributes<HTMLDivElement>) {
  const toneClasses =
    tone === "warning"
      ? "bg-warning-container"
      : "bg-light-surface-container-lowest";
  return (
    <div
      className={`${toneClasses} border border-light-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-lg ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
