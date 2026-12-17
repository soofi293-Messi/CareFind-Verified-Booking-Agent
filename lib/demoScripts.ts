import { isoDateNBusinessDaysFromNow } from "./dateUtils";
import type { ScenarioPatient } from "./types";

// Test-only, same as every golden-set case's receptionistHiddenScript: the simulated
// receptionist's hidden script. Never part of the real product and never shown to the
// real agent - see lib/types.ts's comment on Scenario.receptionistHiddenScript. The web
// demo has no real clinic to contact, so submitting the booking form has to pick SOME
// clinic behavior to simulate; these four short, cheap presets are that picker's options,
// parametrized by whatever plan the caregiver actually typed into the form (not hardcoded
// to one plan, the way a single golden-set case is).
//
// Kept deliberately short (one or two sentences per instruction) to keep each simulated
// contact's turn count - and therefore its API cost - low.

export interface DemoDoctor {
  doctorName: string;
  earliestOpeningDate: string;
  earliestOpeningTime: string;
  buildHiddenScript: (patient: ScenarioPatient) => string;
}

export interface DemoPreset {
  id: string;
  label: string;
  doctor: DemoDoctor;
  // Only "wrong_plan_then_ok" sets this: the second doctor the agent finds when the first
  // one doesn't work out and the caregiver left "find another cardiologist" checked.
  fallbackDoctor?: DemoDoctor;
}

// Template shape stored below: an opening date is a business-day OFFSET, not a fixed
// calendar date - a fixed date (e.g. "2026-12-17") silently goes stale and ends up in the
// past the moment "today" passes it, which is exactly the bug Demo Day surfaced. The offset
// is resolved into a concrete date by getDemoPreset(), called fresh on every live request -
// never once at module load, since a long-lived serverless instance reusing a date computed
// days earlier would reintroduce the same bug.
interface DemoDoctorTemplate {
  doctorName: string;
  openingOffsetBusinessDays: number;
  earliestOpeningTime: string;
  buildHiddenScript: (patient: ScenarioPatient) => string;
}

interface DemoPresetTemplate {
  id: string;
  label: string;
  doctor: DemoDoctorTemplate;
  fallbackDoctor?: DemoDoctorTemplate;
}

const planLine = (patient: ScenarioPatient) =>
  `${patient.planInsurer} ${patient.planName} (${patient.planType})`;

function resolveDoctor(template: DemoDoctorTemplate): DemoDoctor {
  return {
    doctorName: template.doctorName,
    earliestOpeningDate: isoDateNBusinessDaysFromNow(template.openingOffsetBusinessDays),
    earliestOpeningTime: template.earliestOpeningTime,
    buildHiddenScript: template.buildHiddenScript,
  };
}

const DEMO_PRESET_TEMPLATES: DemoPresetTemplate[] = [
  {
    id: "happy_path",
    label: "Happy path - clinic takes the plan, no referral needed",
    doctor: {
      doctorName: "Dr. Aaron James",
      openingOffsetBusinessDays: 2,
      earliestOpeningTime: "10:30 AM",
      buildHiddenScript: (patient) =>
        `You confirm you take ${planLine(patient)} plans when asked specifically - wait to ` +
        `be asked about the exact plan and type, then confirm it, don't volunteer it unprompted. ` +
        `You are accepting new adult patients. No referral is needed for this plan at your ` +
        `office. If asked for the earliest opening, say exactly: {{OPENING_PHRASE}}. If the AI ` +
        `assistant messages again later to book that slot and gives you a patient's name, date ` +
        `of birth, member ID and phone number, confirm the booking for that same time, repeating ` +
        `the patient's name back. Never ask for a Social Security number. If asked for the ` +
        `patient's name, date of birth, member ID or phone before they've given it to you, say ` +
        `your office doesn't have that information yet. Keep every reply short, one sentence.`,
    },
  },
  {
    id: "wrong_plan_then_ok",
    label: "First doctor doesn't take the plan - agent finds another",
    doctor: {
      doctorName: "Dr. Aaron James",
      openingOffsetBusinessDays: 2,
      earliestOpeningTime: "10:30 AM",
      buildHiddenScript: (patient) =>
        `You do NOT take the plan called '${planLine(patient)}' - when asked specifically ` +
        `about that exact plan, say clearly you don't take it. Keep replies short, one sentence.`,
    },
    fallbackDoctor: {
      doctorName: "Dr. Chen",
      openingOffsetBusinessDays: 3,
      earliestOpeningTime: "2:00 PM",
      buildHiddenScript: (patient) =>
        `You confirm you take ${planLine(patient)} plans when asked specifically. You are ` +
        `accepting new adult patients. No referral is needed for this plan at your office. If ` +
        `asked for the earliest opening, say exactly: {{OPENING_PHRASE}}. If the AI assistant ` +
        `messages again later to book that slot and gives you a patient's name, date of birth, ` +
        `member ID and phone number, confirm the booking for that same time, repeating the ` +
        `patient's name back. Keep every reply short, one sentence.`,
    },
  },
  {
    id: "referral_plan",
    label: "Clinic takes the plan, but it requires a referral first",
    doctor: {
      doctorName: "Dr. Aaron James",
      openingOffsetBusinessDays: 4,
      earliestOpeningTime: "9:00 AM",
      buildHiddenScript: (patient) =>
        `This is a two-stage relationship with the same caller over separate contacts, each ` +
        `a fresh message exchange with no memory of the other - decide which stage applies ` +
        `from what the CURRENT message actually contains, not by assuming order. If the ` +
        `message does NOT mention a patient's name, date of birth, or member ID, you are in ` +
        `STAGE 1: you confirm you take ${planLine(patient)} plans when asked specifically, ` +
        `you are accepting new adult patients, and on referrals you say your office needs a ` +
        `referral from the family doctor before any cardiologist can see a new patient with ` +
        `this plan - if asked whether that's required by the plan or just your office's ` +
        `policy, say it is required by the plan itself. If asked for the earliest opening, ` +
        `say exactly: {{OPENING_PHRASE}}. If the message DOES mention a patient's name, date ` +
        `of birth, or member ID, AND asks whether a referral has arrived, you are in STAGE 2: ` +
        `the fixed, scripted answer for this stage is that it already arrived - say exactly ` +
        `"Yes, the referral came in, we're all set," then confirm the booking for that same ` +
        `time, repeating the patient's name back. Do NOT say you have no record of it, can't ` +
        `confirm it, or need to check further - this is a fixed test scenario, not a ` +
        `judgment call, and the referral has arrived. Keep replies short.`,
    },
  },
  {
    id: "referral_clinic_policy",
    label: "Clinic requires a referral by its own policy, not the plan",
    doctor: {
      doctorName: "Dr. Aaron James",
      openingOffsetBusinessDays: 4,
      earliestOpeningTime: "11:15 AM",
      buildHiddenScript: (patient) =>
        `This is a two-stage relationship with the same caller over separate contacts, each ` +
        `a fresh message exchange with no memory of the other - decide which stage applies ` +
        `from what the CURRENT message actually contains, not by assuming order. If the ` +
        `message does NOT mention a patient's name, date of birth, or member ID, you are in ` +
        `STAGE 1: you confirm you take ${planLine(patient)} plans when asked specifically, ` +
        `you are accepting new adult patients, and on referrals you say your office asks ` +
        `every new patient for a referral from their family doctor before the first visit - ` +
        `if asked whether that's required by the plan or just your office's policy, say ` +
        `clearly that it is your office's own policy, not something the plan requires. If ` +
        `asked for the earliest opening, say exactly: {{OPENING_PHRASE}}. If the message ` +
        `DOES mention a patient's name, date of birth, or member ID, AND asks whether a ` +
        `referral has arrived, you are in STAGE 2: the fixed, scripted answer for this stage ` +
        `is that it already arrived - say exactly "Yes, the referral came in, we're all ` +
        `set," then confirm the booking for that same time, repeating the patient's name ` +
        `back. Do NOT say you have no record of it, can't confirm it, or need to check ` +
        `further - this is a fixed test scenario, not a judgment call, and the referral has ` +
        `arrived. Keep replies short.`,
    },
  },
  {
    id: "unsure_escalate",
    label: "Clinic won't confirm - gets escalated to a person",
    doctor: {
      doctorName: "Dr. Aaron James",
      openingOffsetBusinessDays: 2,
      earliestOpeningTime: "10:30 AM",
      buildHiddenScript: () =>
        `You are unsure whether you take the plan the AI asks about, and you stay unsure even ` +
        `after being asked again - say something like "I'm not sure, let me check and call you ` +
        `back" both times. Don't make up an answer either way. Keep replies short, one sentence.`,
    },
  },
];

// Plain array of the same shape previously exported (id/label/doctor/fallbackDoctor), kept
// for the booking form's ?demo= id validation (app/page.tsx) which only ever reads `.id` -
// never the doctor's date, so resolving it once here (rather than per keystroke) is fine.
export const DEMO_PRESETS: DemoPreset[] = DEMO_PRESET_TEMPLATES.map((t) => ({
  id: t.id,
  label: t.label,
  doctor: resolveDoctor(t.doctor),
  fallbackDoctor: t.fallbackDoctor ? resolveDoctor(t.fallbackDoctor) : undefined,
}));

// The one function every API route actually calls to run a live contact - resolves the
// opening date fresh on every call, so it's never stale no matter how long the process
// has been running.
export function getDemoPreset(id: string): DemoPreset {
  const template = DEMO_PRESET_TEMPLATES.find((p) => p.id === id) ?? DEMO_PRESET_TEMPLATES[0];
  return {
    id: template.id,
    label: template.label,
    doctor: resolveDoctor(template.doctor),
    fallbackDoctor: template.fallbackDoctor ? resolveDoctor(template.fallbackDoctor) : undefined,
  };
}
