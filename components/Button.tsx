import type { ButtonHTMLAttributes, ReactNode } from "react";

// Ported from the Stitch prototype's button-primary / button-icon components, plus the
// small Approve/Edit/Reject action pattern from the staff queue screen. "primary" is the
// one solid filled style in the whole design - reserved for the single main action on a
// screen, so it never visually competes with anything else.
type Variant = "primary" | "outline" | "danger-outline" | "icon";
type Size = "lg" | "sm";

const base =
  "inline-flex items-center justify-center rounded-md font-label transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary disabled:opacity-50 disabled:cursor-not-allowed";

const variantClasses: Record<Variant, string> = {
  primary: "bg-light-primary text-light-on-primary hover:bg-light-primary-container focus-visible:ring-offset-2",
  outline:
    "bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low",
  "danger-outline":
    "bg-light-surface-container-lowest text-light-error border border-light-outline-variant hover:bg-light-error-container",
  icon: "rounded-full bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container w-11 h-11 shrink-0",
};

const sizeClasses: Record<Size, string> = {
  lg: "min-h-[48px] px-6 py-3.5 text-label-lg",
  sm: "min-h-[36px] px-3 py-1.5 text-label-md",
};

export function Button({
  variant = "primary",
  size = "lg",
  className = "",
  children,
  ...rest
}: {
  variant?: Variant;
  size?: Size;
  className?: string;
  children: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const sizing = variant === "icon" ? "" : sizeClasses[size];
  return (
    <button className={`${base} ${variantClasses[variant]} ${sizing} ${className}`} {...rest}>
      {children}
    </button>
  );
}
