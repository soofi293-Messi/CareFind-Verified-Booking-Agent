import { appendCareFindText } from "./liveCase";
import type { LiveCase } from "./liveCase";
import { getDemoPreset } from "./demoScripts";
import type { DemoDoctor } from "./demoScripts";
import {
  text2AskToAct,
  text5aShortlistRanOut,
  textReferralOfficePolicyChoice,
  textReferralRequiredByPlan,
} from "./texts";
import type { CaseFacts, Scenario } from "./types";

// Shared by every place a live case's doctor-side facts get decided - the booking-form
// submit route, the caregiver's reply route, and the staff-answer route (a person's manual
// answers "go through the same booking check," per the Stitch design - this is that one
// check, not a second copy of it).
export const workable = (facts: CaseFacts): boolean =>
  facts.planAccepted?.value === "yes" && facts.newPatient?.value === "yes" && facts.referralNeeded !== undefined;

export function describeOutcome(facts: CaseFacts): string {
  if (facts.planAccepted?.value === "no") return "Plan: No";
  if (facts.newPatient?.value === "no") return "New patients: No";
  if (facts.planAccepted?.value === "unsure" || facts.newPatient?.value === "unsure") return "Unsure";
  return "Unclear";
}

export function summarizeReason(facts: CaseFacts, selfBooking: boolean): string {
  const possessive = selfBooking ? "your" : "his";
  if (facts.planAccepted?.value === "no") return `they don't take ${possessive} exact plan`;
  if (facts.newPatient?.value === "no") return "they're not accepting new patients right now";
  return "the office couldn't confirm the details we needed";
}

// Flow 2: "If she picked Dr. A and left the box checked, Text 2 starts with: 'Dr. A's
// office doesn't take his plan, so we checked other cardiologists.'" (text-flows.md) - this
// is that prefix, generalized to any reason the first doctor didn't work out, not just the
// wrong-plan case the PRD's one example covers.
export function fallbackExplanation(originalDoctorName: string, originalFacts: CaseFacts, selfBooking: boolean): string {
  const possessive = selfBooking ? "your" : "his";
  let reason: string;
  if (originalFacts.planAccepted?.value === "no") reason = `doesn't take ${possessive} exact plan`;
  else if (originalFacts.newPatient?.value === "no") reason = "isn't accepting new patients right now";
  else reason = "couldn't confirm the details we needed";
  return `${originalDoctorName}'s office ${reason}, so we checked other cardiologists. `;
}

// The demo preset's hidden script is never persisted on the live case (only its id) - it's
// a pure function of the patient's data, so it's cheaper and simpler to recompute it for
// whichever doctor the case actually ended up with than to store the script text twice.
export function currentDoctorInfo(liveCase: LiveCase): DemoDoctor {
  const preset = getDemoPreset(liveCase.form.demoPresetId);
  if (preset.fallbackDoctor && liveCase.doctorName === preset.fallbackDoctor.doctorName) {
    return preset.fallbackDoctor;
  }
  return preset.doctor;
}

export function buildScenario(liveCase: LiveCase, doctorInfo: DemoDoctor, caregiverSaysYes: boolean): Scenario {
  const selfBooking = liveCase.form.bookingFor === "self";
  return {
    id: liveCase.id,
    description: "Live web-UI case",
    doctorName: liveCase.doctorName,
    clinicName: `${liveCase.doctorName} Cardiology`,
    receptionistHiddenScript: doctorInfo.buildHiddenScript(liveCase.form.patient),
    earliestOpeningDate: doctorInfo.earliestOpeningDate,
    earliestOpeningTime: doctorInfo.earliestOpeningTime,
    patient: liveCase.form.patient,
    caregiverSaysYes,
    caregiverFirstName: liveCase.form.caregiverName,
    selfBooking,
    caregiverNote: liveCase.form.caregiverNote,
  };
}

// After ANY source of doctor-side facts - the AI's verification contact, a fallback
// doctor, or a staff member's manually-recorded answers - this decides the one next text
// and status. One function, so "the same booking check" is literally true, not just
// described that way.
export function applyVerificationOutcome(liveCase: LiveCase): void {
  const selfBooking = liveCase.form.bookingFor === "self";
  if (!workable(liveCase.state.facts)) {
    liveCase.status = "no_doctor_found";
    appendCareFindText(liveCase, text5aShortlistRanOut(`${liveCase.form.travelMiles} miles`, liveCase.form.patient.zip));
  } else if (liveCase.state.facts.referralNeeded?.value === "yes" || liveCase.state.facts.referralNeeded?.value === "unsure") {
    if (liveCase.state.facts.referralReason === "clinic_policy") {
      liveCase.status = "awaiting_referral_choice";
      appendCareFindText(liveCase, textReferralOfficePolicyChoice(liveCase.doctorName));
    } else {
      liveCase.status = "awaiting_done";
      appendCareFindText(liveCase, textReferralRequiredByPlan(liveCase.doctorName));
    }
  } else if (!liveCase.state.facts.opening) {
    // Can happen when a person's manual answers resolve an escalation that never got as
    // far as an opening time (e.g. the clinic refused to talk to the AI before offering
    // one) - there's nothing to ask Priya to say YES to yet, so this stays open rather
    // than sending a YES text with no time in it.
    liveCase.status = "escalated_unresolved";
    appendCareFindText(liveCase, "CareFind: Still confirming available times with the office - we'll text you shortly.");
  } else {
    liveCase.status = "awaiting_yes";
    liveCase.awaitingYesReferralCheck = false;
    appendCareFindText(liveCase, text2AskToAct(liveCase.doctorName, liveCase.state.facts.opening.time, { selfBooking }));
  }
}
