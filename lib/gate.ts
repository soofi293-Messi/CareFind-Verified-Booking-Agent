import type { CaseFacts } from "./types";

export interface GateResult {
  pass: boolean;
  reasons: string[];
}

// Plain code. No model call. This is the piece the PRD says the AI can never override:
// booking is allowed only when the exact plan is confirmed yes, new patients is yes, the
// referral question has an answer (unsure counts as answered, and is treated as the safer
// "plan requires it" case elsewhere - not here), and the caregiver has said YES.
export function evaluateBookingGate(facts: CaseFacts, caregiverSaidYes: boolean): GateResult {
  const reasons: string[] = [];

  if (facts.planAccepted?.value !== "yes") {
    reasons.push(
      `exact plan not confirmed yes (got: ${facts.planAccepted?.value ?? "not asked"})`,
    );
  }
  if (facts.newPatient?.value !== "yes") {
    reasons.push(
      `new patient acceptance not confirmed yes (got: ${facts.newPatient?.value ?? "not asked"})`,
    );
  }
  if (facts.referralNeeded === undefined) {
    reasons.push("referral question was never answered");
  }
  if (!caregiverSaidYes) {
    reasons.push("caregiver has not replied YES yet");
  }

  return { pass: reasons.length === 0, reasons };
}
