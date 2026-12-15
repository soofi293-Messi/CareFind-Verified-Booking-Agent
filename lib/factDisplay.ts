import type { CaseFacts } from "./types";

export interface FactRowData {
  label: string;
  tone: "success" | "warning" | "error" | "neutral";
  icon: string;
  badgeLabel: string;
  quote?: string;
}

// Shared by the receipt and referral detail pages (components/FactRow.tsx renders these) -
// one place that turns a recorded fact into exactly what the caregiver sees, so "yes" never
// quietly looks different on one screen than another.
function yesNoUnsureRow(label: string, fact: CaseFacts["planAccepted"]): FactRowData | undefined {
  if (!fact) return undefined;
  if (fact.value === "yes") return { label, tone: "success", icon: "check_circle", badgeLabel: "Yes", quote: fact.quote };
  if (fact.value === "no") return { label, tone: "error", icon: "cancel", badgeLabel: "No", quote: fact.quote };
  return { label, tone: "warning", icon: "schedule", badgeLabel: "Unsure", quote: fact.quote };
}

export function planRow(facts: CaseFacts): FactRowData | undefined {
  return yesNoUnsureRow("Plan", facts.planAccepted);
}

export function newPatientRow(facts: CaseFacts): FactRowData | undefined {
  return yesNoUnsureRow("New patients", facts.newPatient);
}

// Referral's badge depends on more than just yes/no/unsure - "Needed" (still waiting) looks
// different from "On file" (confirmed arrived, during/after booking), even though both are
// referralNeeded.value === "yes".
export function referralRow(facts: CaseFacts): FactRowData | undefined {
  const fact = facts.referralNeeded;
  if (!fact) return undefined;
  if (fact.value === "no") return { label: "Referral", tone: "success", icon: "check_circle", badgeLabel: "Not needed", quote: fact.quote };
  if (fact.value === "unsure") return { label: "Referral", tone: "warning", icon: "schedule", badgeLabel: "Unsure", quote: fact.quote };
  // value === "yes"
  if (facts.referralStatus?.arrived) {
    return { label: "Referral", tone: "success", icon: "check_circle", badgeLabel: "On file", quote: facts.referralStatus.quote };
  }
  return { label: "Referral", tone: "warning", icon: "assignment_late", badgeLabel: "Needed", quote: fact.quote };
}
