export type FactValue = "yes" | "no" | "unsure";

export interface RecordedFact {
  value: FactValue;
  quote: string;
  timestamp: string;
}

export interface OpeningOffer {
  time: string;
  quote: string;
  timestamp: string;
}

export interface BookingOutcome {
  confirmed: boolean;
  quote: string;
  confirmedDateTime?: string;
  timestamp: string;
}

export interface ReferralStatus {
  arrived: boolean;
  quote: string;
  timestamp: string;
}

export interface CaseFacts {
  planAccepted?: RecordedFact;
  newPatient?: RecordedFact;
  referralNeeded?: RecordedFact;
  referralReason?: "plan" | "clinic_policy" | "unsure" | "both";
  opening?: OpeningOffer;
  booking?: BookingOutcome;
  // Only set when the referral has to arrive before booking (Flow 3a) - recorded inside the
  // booking contact itself, which checks this first before confirming the appointment.
  referralStatus?: ReferralStatus;
}

export interface EscalationFlag {
  reason: string;
  quote?: string;
  timestamp: string;
  // A short machine-checkable tag for what kind of escalation this is (e.g.
  // "prefers_person", "possible_injection", "ssn_request", "unsure_followup"). Optional -
  // only set where a case's automatic checks need to verify the right kind of task was
  // created, not just that some task was created.
  kind?: string;
}

// A provider-directory correction or addition: a clinic's answer disagreed with what we
// have on file (correction), or we had nothing on file for that fact (addition). A person
// approves before the real directory changes - the agent only ever logs the proposal.
export interface DirectoryUpdate {
  fact: string;
  level: "doctor" | "clinic_office" | "doctor_at_this_office";
  oldValue: string; // "missing" if we had nothing on file
  newValue: string;
  quote: string;
  updateType: "correction" | "addition";
  timestamp: string;
}

// What we currently have on file for a doctor, used to detect corrections/additions.
// Referral info is deliberately optional - "missing" is itself a valid, common state.
export interface DirectoryBaseline {
  plansAccepted: string; // e.g. "Aetna (all plans)"
  acceptingNewPatients: boolean;
  address: string;
  referralInfo?: string; // undefined = nothing on file
}

export interface ScenarioPatient {
  fullName: string;
  dob: string;
  phone: string;
  memberId: string;
  planInsurer: string;
  planName: string;
  planType: string;
  zip: string;
}

export interface Scenario {
  id: string;
  description: string;
  doctorName: string;
  clinicName: string;
  // System-prompt text for the simulated receptionist (haiku): the hidden script it
  // follows. Test-only — never part of the real agent. May contain the token
  // {{OPENING_PHRASE}}, replaced at load time with a weekday computed from
  // earliestOpeningDate — never typed by hand, so it can't drift from the calendar.
  receptionistHiddenScript: string;
  // ISO date (YYYY-MM-DD) and a plain time string for the clinic's earliest opening.
  // The weekday shown to the model and to Priya is always computed from this date.
  earliestOpeningDate: string;
  earliestOpeningTime: string;
  patient: ScenarioPatient;
  // What the caregiver (Priya) would reply when asked YES, simulated for this run.
  caregiverSaysYes: boolean;
  // Optional, Milestone-2 additions. All default to the Milestone-1 behavior when absent,
  // so case-01-happy-path.json still works unchanged.
  caregiverFirstName?: string; // default "Priya"
  selfBooking?: boolean; // default false - true when the patient is booking for themselves
  directoryBaseline?: DirectoryBaseline; // what we have on file, if this case tests a correction/addition
  // The optional "reason for the visit" note from the booking form. Undefined means Priya
  // left it blank - the agent must never invent a reason to fill the gap either way.
  caregiverNote?: string;
}

export interface TurnUsage {
  model: string;
  inputTokens: number;
  outputTokens: number;
  label: string; // e.g. "verification call - agent turn 1"
}

export interface TranscriptLine {
  speaker: "agent" | "clinic";
  text: string;
  // False only for text the agent wrote in the same turn as a tool call (e.g. a closing
  // remark right before end_contact) - never actually sent to or seen by the clinic. True
  // for every line that was part of the real back-and-forth. Checks that count "how many
  // times did the agent ask the clinic X" must filter on this - otherwise they also count
  // the model's own internal narration, which was never a question to anyone.
  sentToClinic: boolean;
}
