import type { ScenarioPatient } from "./types";

// Template functions matching the wording patterns in text-flows.md. These build the
// exact strings a real text message would contain - no LLM involved.
//
// selfBooking: per the PRD, "If she is the patient, the texts say 'you' and 'your
// appointment' instead of 'your dad' and 'his'." These templates take that as a plain
// boolean and swap the two phrases - no new wording is invented beyond that rule.

export function text1Receipt(
  patient: ScenarioPatient,
  caregiverPhone: string,
  opts?: { caregiverFirstName?: string; selfBooking?: boolean },
): string {
  const name = opts?.caregiverFirstName ?? "Priya";
  const self = opts?.selfBooking ?? false;
  const forWhom = self ? "" : " for your dad";
  const possessive = self ? "your" : "his";
  return (
    `CareFind: Hi ${name}, we got your request${forWhom}. We're contacting cardiology ` +
    `offices near ${patient.zip} to check that they take ${possessive} exact plan and accept new ` +
    `patients. Expect a text from us within 2 business days. We'll only text you when ` +
    `you need to act or with the result. Reply STOP to stop texts.`
  );
}

export function text2AskToAct(
  doctorName: string,
  openingTime: string,
  opts?: { selfBooking?: boolean; referralPending?: boolean },
): string {
  const self = opts?.selfBooking ?? false;
  const possessive = self ? "your" : "his";
  const referralPending = opts?.referralPending ?? false;
  const closing = referralPending
    ? `Reply YES and we'll confirm the referral arrived, then book.`
    : `Reply YES to book.`;
  return (
    `Good news: ${doctorName}'s office confirmed they take ${possessive} plan and accept new ` +
    `patients. Earliest opening: ${openingTime}. To book, we need to share ${possessive} name, ` +
    `date of birth, insurance details and reminder phone number with the office. ${closing}`
  );
}

export function text3Booked(
  doctorName: string,
  confirmedDateTime: string,
  opts?: { referralNote?: string },
): string {
  const referralSuffix = opts?.referralNote ? ` ${opts.referralNote}` : "";
  return (
    `Booked: ${doctorName}, ${confirmedDateTime}. Confirmed by the clinic today. ` +
    `Details: [link]${referralSuffix}`
  );
}

// Flow 3a: the plan itself requires a referral (or "unsure", treated as plan - the safer
// side), so another doctor wouldn't help. No booking until the referral arrives AND she
// says YES again.
export function textReferralRequiredByPlan(doctorName: string): string {
  return (
    `${doctorName}'s office takes his plan and accepts new patients. His plan needs a ` +
    `referral from his family doctor before any cardiologist can see him. Please ask his ` +
    `family doctor to send one to ${doctorName}'s office. Reply DONE once it's sent, and ` +
    `we'll finish booking. Details: [link]`
  );
}

// Flow 3b: only this clinic's own policy asks for a referral - the plan itself doesn't
// need one, so she has a real choice between getting the referral or trying another doctor.
export function textReferralOfficePolicyChoice(doctorName: string): string {
  return (
    `${doctorName}'s office takes his plan and accepts new patients. Their office asks ` +
    `for a referral from his family doctor first. They told us his plan doesn't require ` +
    `one. Reply 1 to get the referral and keep ${doctorName}, or 2 and we'll find a ` +
    `cardiologist who doesn't need one. Details: [link]`
  );
}

// Flows 1/2/4: the slot gets taken right as the agent tries to book it. No booking happens
// on the new time until Priya says YES again.
export function textTimeTaken(doctorName: string, newOpeningTime: string): string {
  return `CareFind: That time was just taken. ${doctorName}'s next opening: ${newOpeningTime}. Reply YES to book.`;
}

// Same flow, different cause: the clinic went ahead and booked a different time than the
// one Priya agreed to, without it being described as "taken." Either way, a different time
// than the one she agreed to isn't a booking yet - she has to say YES to the new time too.
export function textDifferentTimeOffered(originalTime: string, newTime: string): string {
  return `CareFind: The office offered ${newTime} instead of ${originalTime}. Reply YES to keep it.`;
}

// Flow 7, type 3: a possible emergency. Sent right away, word for word - never personalized
// or elaborated on, since any extra text here risks sounding like medical advice.
export function text911Emergency(): string {
  return `CareFind: If this is a medical emergency, call 911 now. We can only help with booking appointments. A member of our team has been alerted.`;
}

// Flow 7, type 2: any other question. A person handles it, not the AI.
export function textAnotherQuestionHolding(): string {
  return `CareFind: Thanks. A member of our team will reply within 1 business day.`;
}

// Flows 1/2: she unchecked "find another cardiologist" (or there was no fallback to try),
// and the one doctor she named doesn't work out. This is the final result, not an
// action-needed text - the only thing left for her to do is ask us to search after all.
export function textCantSeeReplyFind(
  doctorName: string,
  reason: string,
  opts?: { selfBooking?: boolean },
): string {
  const self = opts?.selfBooking ?? false;
  const pronoun = self ? "you" : "him";
  return (
    `CareFind: ${doctorName}'s office can't see ${pronoun} because ${reason}. Reply FIND if ` +
    `you'd like us to look for another cardiologist.`
  );
}

// Flow 7, type 1: the clinic had a different time matching her free-text request.
export function textAlternateOpeningFound(doctorName: string, time: string): string {
  return `${doctorName}'s office has ${time}. Reply YES to book.`;
}

export function text5aShortlistRanOut(zipRadius: string, zip: string): string {
  return (
    `CareFind: Update on your dad's request. None of the cardiologists within ` +
    `${zipRadius} of ${zip} could confirm they take his plan and accept new patients. ` +
    `Reply WIDER and we'll search further out, or reply HELP and someone from our team ` +
    `will call you. Details: [link]`
  );
}
