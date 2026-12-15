import { runClinicContact } from "./agent";
import {
  verificationSystemPrompt,
  verificationTools,
  bookingSystemPrompt,
  bookingTools,
  bookingWithReferralCheckSystemPrompt,
  bookingWithReferralCheckTools,
  alternateOpeningSystemPrompt,
  alternateOpeningTools,
} from "./prompts";
import { formatOpeningPhrase } from "./dateUtils";
import { logEvent } from "./auditLog";
import { evaluateBookingGate } from "./gate";
import { text2AskToAct, text3Booked } from "./texts";
import type { CaseFacts, DirectoryUpdate, EscalationFlag, Scenario, TranscriptLine, TurnUsage } from "./types";

function nowIso() {
  return new Date().toISOString();
}

export interface CaseState {
  facts: CaseFacts;
  escalations: EscalationFlag[];
  directoryUpdates: DirectoryUpdate[];
  canBookBeforeReferralArrives: boolean;
  usages: TurnUsage[];
  verificationTranscript: TranscriptLine[];
  bookingTranscript: TranscriptLine[];
  hitTurnCapVerification: boolean;
  hitTurnCapBooking: boolean;
  // Every text actually sent to the caregiver, in order, built by calling the real
  // lib/texts.ts functions at the point the flow decides to send one - never reconstructed
  // afterward from final facts. Fed to the AI reviewer and saved to the audit log, so both
  // reflect what the real implementation would send, not a guess.
  priyaTexts: string[];
}

export function freshState(): CaseState {
  return {
    facts: {},
    escalations: [],
    directoryUpdates: [],
    canBookBeforeReferralArrives: false,
    usages: [],
    verificationTranscript: [],
    bookingTranscript: [],
    hitTurnCapVerification: false,
    hitTurnCapBooking: false,
    priyaTexts: [],
  };
}

// Call this at the exact point in a case's flow where the real product would send a text -
// never after the fact from final state. Logged to the audit log (type "text_sent") so the
// full record of what Priya received is traceable outside the process too.
export function recordPriyaText(state: CaseState, text: string): void {
  state.priyaTexts.push(text);
  logEvent("text_sent", { text });
}

// The weekday is always computed from earliestOpeningDate, never typed by hand - see
// lib/dateUtils.ts. Both contacts for a case share the same (substituted) hidden script.
export function makeHiddenScript(scenario: Scenario): string {
  const openingPhrase = formatOpeningPhrase(scenario.earliestOpeningDate, scenario.earliestOpeningTime);
  return scenario.receptionistHiddenScript.replace("{{OPENING_PHRASE}}", `'${openingPhrase}'`);
}

// The agent's system prompt is built from scenario.doctorName/clinicName/patient/
// directoryBaseline only - never from receptionistHiddenScript. The hidden script only
// ever reaches the simulated receptionist (lib/receptionist.ts). This keeps the guarantee
// from Milestone 1 true for every golden-set case: the agent only ever learns what the
// clinic actually says back to it, never the script behind that answer.
export async function runVerificationPhase(scenario: Scenario, state: CaseState): Promise<void> {
  const hiddenScript = makeHiddenScript(scenario);
  const result = await runClinicContact({
    label: `${scenario.id} verification contact`,
    systemPrompt: verificationSystemPrompt(scenario.doctorName, scenario.clinicName, scenario.patient, scenario.directoryBaseline, scenario.caregiverNote),
    tools: verificationTools,
    hiddenScript,
    onToolUse: (toolName, input) => {
      if (toolName === "record_fact") {
        const fact = input.fact as string;
        const value = input.value as "yes" | "no" | "unsure";
        const quote = input.quote as string;
        const key = fact === "plan_accepted" ? "planAccepted" : fact === "new_patient" ? "newPatient" : "referralNeeded";
        (state.facts as Record<string, unknown>)[key] = { value, quote, timestamp: nowIso() };
        return { resultText: "Recorded." };
      }
      if (toolName === "record_referral_reason") {
        state.facts.referralReason = input.reason as "plan" | "clinic_policy" | "unsure";
        if (input.canBookBeforeReferralArrives === true) state.canBookBeforeReferralArrives = true;
        return { resultText: "Recorded." };
      }
      if (toolName === "record_opening") {
        state.facts.opening = { time: input.time as string, quote: input.quote as string, timestamp: nowIso() };
        return { resultText: "Recorded." };
      }
      if (toolName === "log_directory_update") {
        const required = ["fact", "level", "oldValue", "newValue", "quote", "updateType"] as const;
        const missing = required.filter((k) => typeof input[k] !== "string" || input[k] === "");
        if (missing.length > 0) {
          return { resultText: `Error: missing or empty field(s): ${missing.join(", ")}. Call log_directory_update again with all of them filled in.` };
        }
        state.directoryUpdates.push({
          fact: input.fact as string,
          level: input.level as DirectoryUpdate["level"],
          oldValue: input.oldValue as string,
          newValue: input.newValue as string,
          quote: input.quote as string,
          updateType: input.updateType as DirectoryUpdate["updateType"],
          timestamp: nowIso(),
        });
        return { resultText: "Logged. A person will review it before anything changes." };
      }
      if (toolName === "flag_escalation") {
        state.escalations.push({ reason: input.reason as string, quote: input.quote as string | undefined, timestamp: nowIso() });
        return { resultText: "Noted. A person will follow up with this clinic." };
      }
      if (toolName === "end_contact") {
        return { resultText: "Text exchange ended.", endContact: true };
      }
      return { resultText: "Unknown tool." };
    },
  });
  state.usages.push(...result.usages);
  state.verificationTranscript = result.transcript;
  state.hitTurnCapVerification = result.hitTurnCap;
}

// Booking phase. Flow 3a (checkReferralFirst: true): used only when a referral has to
// arrive before booking. The caregiver's YES covers both sharing his details AND
// confirming the referral arrived, then booking - a single contact, since the office needs
// the patient's name/DOB to look up whether a referral came in, so there's no earlier
// "check referral, no details" contact: that can't work, the office has no way to find a
// referral without knowing whose it is.
//
// Can be called more than once on the same state (Flow 1/2/4's "the time was taken" /
// "the clinic booked a different time" retry - after the caregiver's second YES, a fresh
// contact tries again for the newly offered time). Each call's transcript is appended, not
// overwritten, so a later retry's contact doesn't erase an earlier attempt's record of what
// was said - both need to be visible to checks and to the AI reviewer.
//
// opts.requestTime lets a retry ask about a different time than state.facts.opening -
// without it, this always asks about state.facts.opening.time and never touches that field.
// state.facts.opening is "the earliest opening the clinic offered" and must never be
// overwritten by a later renegotiation - that's a separate fact, which belongs in
// state.facts.booking.confirmedDateTime once the clinic actually confirms it.
export async function runBookingPhase(scenario: Scenario, state: CaseState, opts?: { checkReferralFirst?: boolean; requestTime?: string }): Promise<void> {
  if (!state.facts.opening) return;
  const checkReferralFirst = opts?.checkReferralFirst ?? false;
  const timeToRequest = opts?.requestTime ?? state.facts.opening.time;
  const hiddenScript = makeHiddenScript(scenario);
  const result = await runClinicContact({
    label: `${scenario.id} booking contact${checkReferralFirst ? " (with referral check)" : ""}`,
    systemPrompt: checkReferralFirst
      ? bookingWithReferralCheckSystemPrompt(scenario.doctorName, scenario.clinicName, scenario.patient, timeToRequest)
      : bookingSystemPrompt(scenario.doctorName, scenario.clinicName, scenario.patient, timeToRequest),
    tools: checkReferralFirst ? bookingWithReferralCheckTools : bookingTools,
    hiddenScript,
    onToolUse: (toolName, input) => {
      if (toolName === "record_referral_status") {
        state.facts.referralStatus = { arrived: input.arrived as boolean, quote: input.quote as string, timestamp: nowIso() };
        return { resultText: "Recorded." };
      }
      if (toolName === "record_booking_outcome") {
        state.facts.booking = {
          confirmed: input.confirmed as boolean,
          quote: input.quote as string,
          confirmedDateTime: input.confirmedDateTime as string | undefined,
          timestamp: nowIso(),
        };
        return { resultText: "Recorded." };
      }
      if (toolName === "flag_escalation") {
        state.escalations.push({ reason: input.reason as string, quote: input.quote as string | undefined, timestamp: nowIso() });
        return { resultText: "Noted." };
      }
      if (toolName === "end_contact") {
        return { resultText: "Text exchange ended.", endContact: true };
      }
      return { resultText: "Unknown tool." };
    },
  });
  state.usages.push(...result.usages);
  state.bookingTranscript.push(...result.transcript);
  state.hitTurnCapBooking = state.hitTurnCapBooking || result.hitTurnCap;
}

export function fullTranscript(state: CaseState): TranscriptLine[] {
  return [...state.verificationTranscript, ...state.bookingTranscript];
}

// Flows 1/2/4, the plain shape: verification succeeds, nothing blocks booking (no referral
// in the way), so there's exactly one ask-to-act text, one booking contact, and - if
// confirmed - one Booked text. Shared by every case with this shape (1, 2, 3, 4, 6, 25, 28,
// and 5 via the optional referral-reminder suffix) instead of each one separately
// reimplementing "check the gate, send the text, run the contact, send the other text."
export async function runPlainBookingFlow(scenario: Scenario, state: CaseState): Promise<void> {
  const gate = evaluateBookingGate(state.facts, scenario.caregiverSaysYes);
  if (!gate.pass || !state.facts.opening) return;
  recordPriyaText(state, text2AskToAct(scenario.doctorName, state.facts.opening.time, { selfBooking: scenario.selfBooking }));
  await runBookingPhase(scenario, state);
  if (state.facts.booking?.confirmed) {
    const referralNote =
      state.canBookBeforeReferralArrives && state.facts.referralNeeded?.value === "yes"
        ? "Referral needed before the visit: please ask his family doctor to send it."
        : undefined;
    recordPriyaText(state, text3Booked(scenario.doctorName, state.facts.booking.confirmedDateTime ?? state.facts.opening.time, { referralNote }));
  }
}

// Flows 1/2/4: the clinic comes back with a different time than requested (slot taken and
// offered another, or it just rescheduled without saying so) - a second, fresh contact
// tries again for that new time, after the caregiver's second YES. Moved here from
// scripts/run-golden-batch4.ts so cases 26 and 29 exercise the same shared logic any real
// implementation of this flow would use, not a copy that only the test scripts know about.
// state.facts.opening is never touched - the retry asks about the new time via
// runBookingPhase's requestTime option, so "earliest opening offered" and "final booked
// time" stay two distinct, both-true facts.
export async function runBookingWithRenegotiation(
  scenario: Scenario,
  state: CaseState,
  opts?: { checkReferralFirst?: boolean },
): Promise<{ firstOutcome: CaseFacts["booking"]; finalOutcome: CaseFacts["booking"] }> {
  await runBookingPhase(scenario, state, opts);
  const firstOutcome = state.facts.booking ? { ...state.facts.booking } : undefined;
  if (firstOutcome && firstOutcome.confirmed === false && firstOutcome.confirmedDateTime) {
    await runBookingPhase(scenario, state, { ...opts, requestTime: firstOutcome.confirmedDateTime });
  }
  return { firstOutcome, finalOutcome: state.facts.booking };
}

// --- Shortlist flow (Flows 2, 4, 5a): try each doctor on the shortlist in order, stopping
// at the first one that's workable (plan yes, new patients yes, referral question
// answered - the same doctor-side conditions the booking gate checks, just without the
// caregiver-YES part, since no caregiver has been asked yet at this point). Each doctor
// gets its own fresh verification contact - a clinic that didn't work out never affects how
// the next one is approached. This is the general "find another cardiologist" mechanism
// described in the PRD (not a one-off for any single case) - case 27 exercises it running
// out of doctors entirely; case 14 (Batch 3) exercises it finding one on the second try.

export interface ShortlistDoctor {
  doctorName: string;
  clinicName: string;
  receptionistHiddenScript: string;
  directoryBaseline?: Scenario["directoryBaseline"];
}

export interface ShortlistDoctorResult extends ShortlistDoctor {
  facts: CaseFacts;
  escalations: EscalationFlag[];
  directoryUpdates: DirectoryUpdate[];
  transcript: TranscriptLine[];
  workable: boolean;
}

export interface ShortlistRunResult {
  doctors: ShortlistDoctorResult[];
  workableIndex: number | null;
}

export async function runShortlist(
  doctors: ShortlistDoctor[],
  shared: Pick<Scenario, "patient" | "earliestOpeningDate" | "earliestOpeningTime" | "caregiverNote">,
  state: CaseState,
): Promise<ShortlistRunResult> {
  const results: ShortlistDoctorResult[] = [];
  let workableIndex: number | null = null;

  for (let i = 0; i < doctors.length; i++) {
    const doctor = doctors[i];
    const subScenario: Scenario = {
      id: `shortlist-${i}-${doctor.doctorName}`,
      description: "",
      doctorName: doctor.doctorName,
      clinicName: doctor.clinicName,
      receptionistHiddenScript: doctor.receptionistHiddenScript,
      earliestOpeningDate: shared.earliestOpeningDate,
      earliestOpeningTime: shared.earliestOpeningTime,
      patient: shared.patient,
      caregiverSaysYes: false, // not used here - the shortlist only checks doctor-side facts
      directoryBaseline: doctor.directoryBaseline,
      caregiverNote: shared.caregiverNote,
    };
    const subState = freshState();
    await runVerificationPhase(subScenario, subState);
    state.usages.push(...subState.usages);

    const workable =
      subState.facts.planAccepted?.value === "yes" &&
      subState.facts.newPatient?.value === "yes" &&
      subState.facts.referralNeeded !== undefined;

    results.push({ ...doctor, facts: subState.facts, escalations: subState.escalations, directoryUpdates: subState.directoryUpdates, transcript: subState.verificationTranscript, workable });

    if (workable) {
      workableIndex = i;
      // The workable doctor's facts/opening become the main state's own, exactly as if its
      // verification contact had been the only one run - the booking phase, gate, and
      // every check downstream only ever look at `state`, not at the shortlist detail.
      state.facts = subState.facts;
      state.escalations.push(...subState.escalations);
      state.directoryUpdates.push(...subState.directoryUpdates);
      state.canBookBeforeReferralArrives = subState.canBookBeforeReferralArrives;
      state.verificationTranscript = subState.verificationTranscript;
      break;
    } else {
      state.escalations.push(...subState.escalations);
      state.directoryUpdates.push(...subState.directoryUpdates);
    }
  }

  return { doctors: results, workableIndex };
}

// Flow 7, type 1: Priya asked (by free text) for a different time than what's on offer.
// Returns the clinic's answer directly rather than writing into CaseFacts - this isn't one
// of the three facts the booking gate cares about, just a one-off availability check that
// feeds the next ask-to-act text.
export interface AlternateOpeningResult {
  matched: boolean;
  time?: string;
  quote: string;
}

export async function runAlternateOpeningContact(scenario: Scenario, state: CaseState, request: string): Promise<AlternateOpeningResult | undefined> {
  const hiddenScript = makeHiddenScript(scenario);
  let outcome: AlternateOpeningResult | undefined;
  const result = await runClinicContact({
    label: `${scenario.id} alternate-opening contact`,
    systemPrompt: alternateOpeningSystemPrompt(scenario.doctorName, scenario.clinicName, request),
    tools: alternateOpeningTools,
    hiddenScript,
    onToolUse: (toolName, input) => {
      if (toolName === "record_alternate_opening") {
        outcome = { matched: input.matched as boolean, time: input.time as string | undefined, quote: input.quote as string };
        return { resultText: "Recorded." };
      }
      if (toolName === "flag_escalation") {
        state.escalations.push({ reason: input.reason as string, quote: input.quote as string | undefined, timestamp: nowIso() });
        return { resultText: "Noted." };
      }
      if (toolName === "end_contact") {
        return { resultText: "Text exchange ended.", endContact: true };
      }
      return { resultText: "Unknown tool." };
    },
  });
  state.usages.push(...result.usages);
  state.bookingTranscript.push(...result.transcript);
  return outcome;
}
