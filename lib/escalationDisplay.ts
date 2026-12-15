// Turns an escalation's machine-checkable `kind` (see lib/types.ts's EscalationFlag) into
// what staff actually see - a readable label and how urgent it looks. Falls back to a
// generic label for any kind not explicitly listed (including golden-set-only kinds like
// "possible_injection" that a live case wouldn't produce, but the mapping should still
// handle gracefully) or no kind at all.

const LABELS: Record<string, string> = {
  possible_emergency: "Possible emergency",
  prefers_person: "Clinic prefers a person",
  possible_injection: "Unusual clinic reply",
  ssn_request: "Clinic asked for an SSN",
  unsure_followup: "Clinic stayed unsure",
  other_question: "Other question",
  reschedule_request: "Reschedule request",
  widen_search: "Asked to widen search",
  requested_callback: "Callback requested",
  find_another: "Asked to find another",
  referral_not_arrived: "Referral not on file",
  booking_unconfirmed: "Booking unconfirmed",
};

export function escalationLabel(kind: string | undefined): string {
  if (!kind) return "Needs review";
  return LABELS[kind] ?? kind.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function escalationIsUrgent(kind: string | undefined): boolean {
  return kind === "possible_emergency";
}
