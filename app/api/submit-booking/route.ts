import { NextResponse } from "next/server";
import { freshState, recordPriyaText, runShortlist, runVerificationPhase } from "@/lib/goldenHelpers";
import { getDemoPreset } from "@/lib/demoScripts";
import {
  text1Receipt,
  text2AskToAct,
  text5aShortlistRanOut,
  textCantSeeReplyFind,
  textReferralOfficePolicyChoice,
  textReferralRequiredByPlan,
} from "@/lib/texts";
import { saveLiveCase } from "@/lib/liveCase";
import type { BookingFormInput, CaseStatus, LiveCase, OfficeChecked, ThreadEntry } from "@/lib/liveCase";
import { describeOutcome, fallbackExplanation, summarizeReason, workable } from "@/lib/liveCaseFlow";
import type { CaseFacts, Scenario } from "@/lib/types";

export async function POST(req: Request) {
  const form = (await req.json()) as BookingFormInput;
  const preset = getDemoPreset(form.demoPresetId);
  const selfBooking = form.bookingFor === "self";

  const doctorName = form.doctorName?.trim() || preset.doctor.doctorName;
  const clinicName = `${doctorName} Cardiology`;

  const state = freshState();

  // Text 1 (the receipt) goes out the moment the form is submitted, before any clinic is
  // contacted - same as the real product's Flow 0, not something that waits on the agent.
  recordPriyaText(
    state,
    text1Receipt(form.patient, form.caregiverPhone, {
      caregiverFirstName: form.caregiverName,
      selfBooking,
    }),
  );

  const primaryScenario: Scenario = {
    id: `live-${Date.now()}`,
    description: "Live web-UI case",
    doctorName,
    clinicName,
    receptionistHiddenScript: preset.doctor.buildHiddenScript(form.patient),
    earliestOpeningDate: preset.doctor.earliestOpeningDate,
    earliestOpeningTime: preset.doctor.earliestOpeningTime,
    patient: form.patient,
    caregiverSaysYes: false,
    caregiverFirstName: form.caregiverName,
    selfBooking,
    caregiverNote: form.caregiverNote,
  };

  await runVerificationPhase(primaryScenario, state);

  const officesChecked: OfficeChecked[] = [];
  let finalDoctorName = doctorName;
  let fallbackTried = false;
  // Snapshot of the originally-picked doctor's facts, taken before a fallback doctor's
  // verification overwrites state.facts - needed for the "Dr. A's office doesn't take his
  // plan, so we checked other cardiologists" prefix (Flow 2, text-flows.md), which has to
  // explain why we moved on using the FIRST doctor's answer, not the second one's.
  let originalFacts: CaseFacts | null = null;

  if (!workable(state.facts)) {
    originalFacts = { ...state.facts };
    officesChecked.push({
      doctorName,
      result: describeOutcome(state.facts),
      quote: state.facts.planAccepted?.quote || state.facts.newPatient?.quote || "",
    });

    // Demo scope: at most one fallback doctor (the preset's own), not a real directory
    // search - enough to show the "find another cardiologist" mechanism working, within a
    // tight API budget. See lib/demoScripts.ts.
    if (form.findAnotherIfCantSee && preset.fallbackDoctor) {
      fallbackTried = true;
      const fb = preset.fallbackDoctor;
      const shortlistResult = await runShortlist(
        [{ doctorName: fb.doctorName, clinicName: `${fb.doctorName} Cardiology`, receptionistHiddenScript: fb.buildHiddenScript(form.patient) }],
        {
          patient: form.patient,
          earliestOpeningDate: fb.earliestOpeningDate,
          earliestOpeningTime: fb.earliestOpeningTime,
          caregiverNote: form.caregiverNote,
        },
        state,
      );
      if (shortlistResult.workableIndex !== null) {
        finalDoctorName = fb.doctorName;
      } else {
        officesChecked.push({
          doctorName: fb.doctorName,
          result: describeOutcome(shortlistResult.doctors[0].facts),
          quote: shortlistResult.doctors[0].facts.planAccepted?.quote || shortlistResult.doctors[0].facts.newPatient?.quote || "",
        });
      }
    }
  }

  let status: CaseStatus;

  // Only applies when she picked a specific doctor, left the box checked, AND that doctor
  // actually got replaced by a workable fallback - matches text-flows.md's Flow 2 condition
  // exactly ("If she picked Dr. A and left the box checked"), not the "no, find one for me"
  // path (there was never a named doctor to explain moving on from).
  const usedFallback = Boolean(form.doctorName) && fallbackTried && finalDoctorName !== doctorName && workable(state.facts);
  const fallbackPrefix = usedFallback && originalFacts ? fallbackExplanation(doctorName, originalFacts, selfBooking) : "";

  if (!workable(state.facts)) {
    if (form.findAnotherIfCantSee) {
      status = "no_doctor_found";
      recordPriyaText(state, text5aShortlistRanOut(`${form.travelMiles} miles`, form.patient.zip));
    } else {
      status = "cant_see_patient";
      recordPriyaText(state, textCantSeeReplyFind(doctorName, summarizeReason(state.facts, selfBooking), { selfBooking }));
    }
  } else if (state.facts.referralNeeded?.value === "yes" || state.facts.referralNeeded?.value === "unsure") {
    if (state.facts.referralReason === "clinic_policy") {
      status = "awaiting_referral_choice";
      recordPriyaText(state, fallbackPrefix + textReferralOfficePolicyChoice(finalDoctorName));
    } else {
      status = "awaiting_done";
      recordPriyaText(state, fallbackPrefix + textReferralRequiredByPlan(finalDoctorName));
    }
  } else {
    status = "awaiting_yes";
    recordPriyaText(state, fallbackPrefix + text2AskToAct(finalDoctorName, state.facts.opening!.time, { selfBooking }));
  }

  const thread: ThreadEntry[] = state.priyaTexts.map((text) => ({
    from: "carefind",
    text,
    at: new Date().toISOString(),
  }));

  const liveCase: LiveCase = {
    id: primaryScenario.id,
    createdAt: new Date().toISOString(),
    form,
    doctorName: finalDoctorName,
    status,
    officesChecked,
    state,
    thread,
    awaitingYesReferralCheck: false,
    fallbackTried,
    escalationResolutions: {},
    correctionDecisions: {},
  };
  saveLiveCase(liveCase);

  return NextResponse.json({ ok: true, caseId: liveCase.id, status, priyaTexts: state.priyaTexts });
}
