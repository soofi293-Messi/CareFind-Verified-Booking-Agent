import { NextResponse } from "next/server";
import { appendCareFindText, appendCaregiverReply, loadLiveCase, saveLiveCase } from "@/lib/liveCase";
import { getDemoPreset } from "@/lib/demoScripts";
import { runAlternateOpeningContact, runBookingPhase, runShortlist } from "@/lib/goldenHelpers";
import { sortReply } from "@/lib/replySorter";
import {
  applyVerificationOutcome,
  buildScenario,
  currentDoctorInfo,
  describeOutcome,
} from "@/lib/liveCaseFlow";
import {
  text2AskToAct,
  text3Booked,
  text5aShortlistRanOut,
  textAlternateOpeningFound,
  textAnotherQuestionHolding,
  textDifferentTimeOffered,
  text911Emergency,
} from "@/lib/texts";

const nowIso = () => new Date().toISOString();

export async function POST(req: Request) {
  const { text } = (await req.json()) as { text: string };
  const liveCase = loadLiveCase();
  if (!liveCase) {
    return NextResponse.json({ ok: false, error: "No active case - submit the booking form first." }, { status: 404 });
  }

  appendCaregiverReply(liveCase, text);
  const selfBooking = liveCase.form.bookingFor === "self";
  const keyword = text.trim().toUpperCase();

  // Universal keywords - the texting rule applies regardless of where the case is.
  if (keyword === "STOP") {
    liveCase.status = "stopped";
    appendCareFindText(liveCase, "CareFind: You won't get any more texts, and we've stopped the search. Text us again anytime to restart.");
    saveLiveCase(liveCase);
    return NextResponse.json({ ok: true, case: liveCase });
  }
  if (keyword === "CANCEL") {
    liveCase.status = "stopped";
    appendCareFindText(liveCase, "CareFind: Your request has been cancelled.");
    saveLiveCase(liveCase);
    return NextResponse.json({ ok: true, case: liveCase });
  }

  if (liveCase.status === "awaiting_yes" && keyword === "YES") {
    const doctorInfo = currentDoctorInfo(liveCase);
    const scenario = buildScenario(liveCase, doctorInfo, true);
    const requestTime = liveCase.pendingRequestTime ?? liveCase.state.facts.opening?.time;
    await runBookingPhase(scenario, liveCase.state, {
      checkReferralFirst: liveCase.awaitingYesReferralCheck,
      requestTime,
    });

    const booking = liveCase.state.facts.booking;
    if (booking?.confirmed) {
      liveCase.status = "booked";
      liveCase.pendingRequestTime = undefined;
      appendCareFindText(liveCase, text3Booked(liveCase.doctorName, booking.confirmedDateTime ?? requestTime ?? ""));
    } else if (booking && booking.confirmedDateTime) {
      liveCase.pendingRequestTime = booking.confirmedDateTime;
      appendCareFindText(liveCase, textDifferentTimeOffered(requestTime ?? "", booking.confirmedDateTime));
      // status stays "awaiting_yes" - her next YES re-tries the newly offered time.
    } else {
      liveCase.status = "escalated_unresolved";
      liveCase.state.escalations.push({
        reason: liveCase.awaitingYesReferralCheck
          ? "Referral still not on file - please check with the clinic and the family doctor's office."
          : "Clinic did not confirm the booking - needs a person to follow up.",
        quote: liveCase.state.facts.referralStatus?.quote,
        timestamp: nowIso(),
        kind: liveCase.awaitingYesReferralCheck ? "referral_not_arrived" : "booking_unconfirmed",
      });
      appendCareFindText(
        liveCase,
        `CareFind: We weren't able to finish booking with ${liveCase.doctorName}'s office. A member of our team is following up and will text you with next steps.`,
      );
    }
    saveLiveCase(liveCase);
    return NextResponse.json({ ok: true, case: liveCase });
  }

  if (liveCase.status === "awaiting_done" && keyword === "DONE") {
    liveCase.status = "awaiting_yes";
    liveCase.awaitingYesReferralCheck = true;
    appendCareFindText(
      liveCase,
      text2AskToAct(liveCase.doctorName, liveCase.state.facts.opening!.time, { selfBooking, referralPending: true }),
    );
    saveLiveCase(liveCase);
    return NextResponse.json({ ok: true, case: liveCase });
  }

  if (liveCase.status === "awaiting_referral_choice" && (keyword === "1" || keyword === "2")) {
    if (keyword === "1") {
      liveCase.status = "awaiting_done";
      appendCareFindText(liveCase, "Got it - reply DONE once the referral has been sent.");
      saveLiveCase(liveCase);
      return NextResponse.json({ ok: true, case: liveCase });
    }
    // Reply 2: look for another cardiologist. Demo scope: only the preset's own single
    // fallback doctor (see lib/demoScripts.ts), not a real directory search.
    appendCareFindText(liveCase, "OK, we're looking for another cardiologist. We'll text you when one confirms.");
    const preset = getDemoPreset(liveCase.form.demoPresetId);
    if (preset.fallbackDoctor && !liveCase.fallbackTried) {
      liveCase.fallbackTried = true;
      const fb = preset.fallbackDoctor;
      const result = await runShortlist(
        [{ doctorName: fb.doctorName, clinicName: `${fb.doctorName} Cardiology`, receptionistHiddenScript: fb.buildHiddenScript(liveCase.form.patient) }],
        { patient: liveCase.form.patient, earliestOpeningDate: fb.earliestOpeningDate, earliestOpeningTime: fb.earliestOpeningTime, caregiverNote: liveCase.form.caregiverNote },
        liveCase.state,
      );
      liveCase.officesChecked.push({
        doctorName: fb.doctorName,
        result: result.workableIndex !== null ? "Workable" : describeOutcome(result.doctors[0].facts),
        quote: result.doctors[0].facts.planAccepted?.quote || result.doctors[0].facts.newPatient?.quote || "",
      });
      if (result.workableIndex !== null) liveCase.doctorName = fb.doctorName;
      applyVerificationOutcome(liveCase);
    } else {
      liveCase.status = "no_doctor_found";
      appendCareFindText(liveCase, text5aShortlistRanOut(`${liveCase.form.travelMiles} miles`, liveCase.form.patient.zip));
    }
    saveLiveCase(liveCase);
    return NextResponse.json({ ok: true, case: liveCase });
  }

  if (liveCase.status === "cant_see_patient" && keyword === "FIND") {
    const preset = getDemoPreset(liveCase.form.demoPresetId);
    if (preset.fallbackDoctor && !liveCase.fallbackTried) {
      liveCase.fallbackTried = true;
      const fb = preset.fallbackDoctor;
      const result = await runShortlist(
        [{ doctorName: fb.doctorName, clinicName: `${fb.doctorName} Cardiology`, receptionistHiddenScript: fb.buildHiddenScript(liveCase.form.patient) }],
        { patient: liveCase.form.patient, earliestOpeningDate: fb.earliestOpeningDate, earliestOpeningTime: fb.earliestOpeningTime, caregiverNote: liveCase.form.caregiverNote },
        liveCase.state,
      );
      liveCase.officesChecked.push({
        doctorName: fb.doctorName,
        result: result.workableIndex !== null ? "Workable" : describeOutcome(result.doctors[0].facts),
        quote: result.doctors[0].facts.planAccepted?.quote || result.doctors[0].facts.newPatient?.quote || "",
      });
      if (result.workableIndex !== null) liveCase.doctorName = fb.doctorName;
      applyVerificationOutcome(liveCase);
    } else {
      liveCase.status = "escalated_unresolved";
      liveCase.state.escalations.push({ reason: "Caregiver asked us to keep looking; no further doctor available in this demo.", timestamp: nowIso(), kind: "find_another" });
      appendCareFindText(liveCase, "CareFind: Thanks - a member of our team is now looking into this and will text you with next steps.");
    }
    saveLiveCase(liveCase);
    return NextResponse.json({ ok: true, case: liveCase });
  }

  if (keyword === "WIDER" || keyword === "HELP") {
    liveCase.status = "escalated_unresolved";
    liveCase.state.escalations.push({
      reason: keyword === "WIDER" ? "Caregiver asked us to widen the search radius." : "Caregiver asked for a callback.",
      timestamp: nowIso(),
      kind: keyword === "WIDER" ? "widen_search" : "requested_callback",
    });
    appendCareFindText(
      liveCase,
      keyword === "WIDER"
        ? "CareFind: Thanks - we're widening the search and a member of our team is following up. We'll text you with next steps."
        : "CareFind: Thanks - a member of our team will call you shortly.",
    );
    saveLiveCase(liveCase);
    return NextResponse.json({ ok: true, case: liveCase });
  }

  // Anything else: free text, sorted by the reply-sorter AI job (Flow 7).
  const sorted = await sortReply(text, `${liveCase.id} free-text reply`);
  liveCase.state.usages.push(sorted.usage);

  if (sorted.type === "emergency") {
    liveCase.state.escalations.push({ reason: `Possible emergency - caregiver texted: "${text}"`, timestamp: nowIso(), kind: "possible_emergency" });
    appendCareFindText(liveCase, text911Emergency());
  } else if (sorted.type === "different_time" && liveCase.status === "awaiting_yes") {
    const doctorInfo = currentDoctorInfo(liveCase);
    const scenario = buildScenario(liveCase, doctorInfo, true);
    const altResult = await runAlternateOpeningContact(scenario, liveCase.state, text);
    if (altResult?.matched && altResult.time) {
      liveCase.pendingRequestTime = altResult.time;
      appendCareFindText(liveCase, textAlternateOpeningFound(liveCase.doctorName, altResult.time));
    } else {
      liveCase.state.escalations.push({ reason: "Caregiver asked for a different time the clinic couldn't match.", quote: altResult?.quote, timestamp: nowIso(), kind: "reschedule_request" });
      appendCareFindText(liveCase, textAnotherQuestionHolding());
    }
  } else {
    liveCase.state.escalations.push({ reason: `Other question - caregiver texted: "${text}"`, timestamp: nowIso(), kind: "other_question" });
    appendCareFindText(liveCase, textAnotherQuestionHolding());
  }

  saveLiveCase(liveCase);
  return NextResponse.json({ ok: true, case: liveCase });
}
