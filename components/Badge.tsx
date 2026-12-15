import type { ReactNode } from "react";

// Ported from the Stitch prototype's badge-success / badge-warning components. "error" and
// "neutral" extend the same pattern with the design's existing error/surface tokens - the
// prototype never needed them, but our fact model has a real "no" state and a plain
// informational state that need their own clearly distinct look, not a reuse of success or
// warning for something that isn't yes or unsure.
type Tone = "success" | "warning" | "error" | "neutral";

const toneClasses: Record<Tone, string> = {
  success: "bg-success-container text-on-success-container",
  warning: "bg-warning-container text-on-warning-container",
  error: "bg-light-error-container text-light-on-error-container",
  neutral: "bg-light-surface-container text-light-on-surface-variant",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-label-md ${toneClasses[tone]}`}
    >
      {children}
    </span>
  );
}

// Maps our FactValue ("yes" | "no" | "unsure") straight to the badge tone the caregiver and
// staff screens should show - "unsure" is always warning (amber), never silently merged
// with a confirmed "yes".
export function factValueBadgeTone(value: "yes" | "no" | "unsure" | undefined): Tone {
  if (value === "yes") return "success";
  if (value === "no") return "error";
  if (value === "unsure") return "warning";
  return "neutral";
}

export function factValueLabel(value: "yes" | "no" | "unsure" | undefined): string {
  if (value === "yes") return "Yes";
  if (value === "no") return "No";
  if (value === "unsure") return "Unsure";
  return "Not confirmed";
}
