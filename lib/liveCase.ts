import fs from "fs";
import os from "os";
import path from "path";
import type { ScenarioPatient } from "./types";
import type { CaseState } from "./goldenHelpers";

// The web UI's prototype rule: no database, one case running at a time, saved to a JSON
// file - per CLAUDE.md's Milestone 3 tech choice. Overwritten on each new booking-form
// submission, same pattern the golden-set runner already uses for its own saved results.
//
// Saved under the OS temp directory, not the project's own data/ folder - on Vercel, the
// deployed code bundle is read-only, but /tmp is writable, and os.tmpdir() resolves to
// exactly that in production while still resolving to a normal local temp dir in dev. The
// one tradeoff: if Vercel spins up a fresh server instance mid-demo, the saved case can
// reset - acceptable for a portfolio demo, not something a real product could rely on.

export interface BookingFormInput {
  bookingFor: "self" | "other";
  caregiverName: string;
  caregiverPhone: string;
  patient: ScenarioPatient;
  travelMiles: number;
  doctorName?: string; // undefined when she picked "no, find one for me"
  findAnotherIfCantSee: boolean;
  contactPreference: "patient" | "caregiver";
  caregiverNote?: string;
  // Test-only control (never part of the real CareFind form) - which lib/demoScripts.ts
  // preset the simulated receptionist follows, since there's no real clinic to contact.
  demoPresetId: string;
}

export type CaseStatus =
  | "awaiting_yes"
  | "awaiting_done"
  | "awaiting_referral_choice"
  | "booked"
  | "cant_see_patient"
  | "no_doctor_found"
  | "stopped"
  | "escalated_unresolved";

export interface OfficeChecked {
  doctorName: string;
  result: string;
  quote: string;
}

// One combined, time-ordered view of the whole conversation for the UI - CareFind's texts
// (already tracked in state.priyaTexts) interleaved with whatever the caregiver typed back,
// which CaseState has no field for since that's a golden-set/testing type, not a web-UI one.
export interface ThreadEntry {
  from: "carefind" | "caregiver";
  text: string;
  at: string;
}

export interface LiveCase {
  id: string;
  createdAt: string;
  form: BookingFormInput;
  doctorName: string; // the doctor the case is currently/finally with - display name
  status: CaseStatus;
  officesChecked: OfficeChecked[];
  state: CaseState;
  thread: ThreadEntry[];
  // True once the caregiver has replied DONE (or 1, then DONE) after a plan-required
  // referral text - the next YES's booking contact must check the referral arrived before
  // booking, instead of booking straight away.
  awaitingYesReferralCheck: boolean;
  // Whether the demo preset's one fallback doctor (see lib/demoScripts.ts) has already been
  // tried, so a later FIND/2 reply doesn't try the same one twice.
  fallbackTried: boolean;
  // Set when the clinic offered a different time than originally requested (slot taken, or
  // it just rescheduled) - the next YES should ask about THIS time, not the original
  // opening. state.facts.opening is never overwritten, so this is the only place that
  // tracks "what we'll actually ask for next."
  pendingRequestTime?: string;
  // Staff-queue resolution state, keyed by index into state.escalations /
  // state.directoryUpdates. Tracked here, not on EscalationFlag/DirectoryUpdate themselves,
  // because those two types are shared with the golden-set evaluator (lib/goldenRunner.ts)
  // and its checks - adding a web-UI-only field to them risks a tested type drifting under
  // Milestone 2's code without need.
  escalationResolutions: Record<number, EscalationResolution>;
  correctionDecisions: Record<number, { action: "approved" | "rejected"; editedValue?: string }>;
}

export interface EscalationResolution {
  resolvedAt: string;
  // Set when resolved via the "Record the clinic's answers" form - those answers were
  // written straight into state.facts and re-ran the booking check, not just closed out.
  answeredByStaff?: boolean;
  // Set when resolved without answers (clinic closed, doctor retired, etc.) - required by
  // the UI in that case, per the Stitch design's "Required if resolving without answers".
  reason?: string;
  // Set only for a "possible emergency" row's outcome log (Reached, no answer, etc.).
  outcome?: string;
}

export function appendCareFindText(c: LiveCase, text: string): void {
  c.thread.push({ from: "carefind", text, at: new Date().toISOString() });
}

export function appendCaregiverReply(c: LiveCase, text: string): void {
  c.thread.push({ from: "caregiver", text, at: new Date().toISOString() });
}

const LIVE_CASE_PATH = path.join(os.tmpdir(), "carefind-live-case.json");

export function saveLiveCase(c: LiveCase): void {
  fs.mkdirSync(path.dirname(LIVE_CASE_PATH), { recursive: true });
  fs.writeFileSync(LIVE_CASE_PATH, JSON.stringify(c, null, 2));
}

export function loadLiveCase(): LiveCase | null {
  if (!fs.existsSync(LIVE_CASE_PATH)) return null;
  return JSON.parse(fs.readFileSync(LIVE_CASE_PATH, "utf-8")) as LiveCase;
}
