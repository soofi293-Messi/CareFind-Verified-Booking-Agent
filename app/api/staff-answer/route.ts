import { NextResponse } from "next/server";
import { loadLiveCase, saveLiveCase } from "@/lib/liveCase";
import { applyVerificationOutcome } from "@/lib/liveCaseFlow";
import type { FactValue } from "@/lib/types";

interface StaffAnswerBody {
  index: number;
  plan: FactValue;
  newPatient: FactValue;
  referral: "needed" | "not_needed" | "unsure";
  exactWords: string;
  // Only used if the case never got as far as an opening time (e.g. the clinic refused
  // to talk to the AI before offering one) - optional, since most escalations already
  // have state.facts.opening set from before things went wrong.
  openingTime?: string;
}

const nowIso = () => new Date().toISOString();

// "Answers go through the same booking check. If all pass, we text Priya to confirm." -
// this is that check: a person's manually-recorded answers overwrite state.facts exactly
// like the AI's own record_fact tool calls would, then applyVerificationOutcome (the one
// shared decision function - see lib/liveCaseFlow.ts) decides what happens next. The code
// gate downstream of this still requires the caregiver's own YES before anything is
// booked - a person completing the clinic side never substitutes for that.
export async function POST(req: Request) {
  const body = (await req.json()) as StaffAnswerBody;
  const liveCase = loadLiveCase();
  if (!liveCase) {
    return NextResponse.json({ ok: false, error: "No active case." }, { status: 404 });
  }

  const now = nowIso();
  liveCase.state.facts.planAccepted = { value: body.plan, quote: body.exactWords, timestamp: now };
  liveCase.state.facts.newPatient = { value: body.newPatient, quote: body.exactWords, timestamp: now };
  liveCase.state.facts.referralNeeded = {
    value: body.referral === "needed" ? "yes" : body.referral === "not_needed" ? "no" : "unsure",
    quote: body.exactWords,
    timestamp: now,
  };
  // A person filling in this form hasn't separately asked "is that the plan's rule or the
  // office's policy" - unsure is treated as plan, the same safer-side default used
  // everywhere else in the product when that distinction isn't known.
  if (body.referral === "needed" && !liveCase.state.facts.referralReason) {
    liveCase.state.facts.referralReason = "plan";
  }
  if (body.openingTime && !liveCase.state.facts.opening) {
    liveCase.state.facts.opening = { time: body.openingTime, quote: body.exactWords, timestamp: now };
  }

  liveCase.escalationResolutions[body.index] = { resolvedAt: now, answeredByStaff: true };

  applyVerificationOutcome(liveCase);

  saveLiveCase(liveCase);
  return NextResponse.json({ ok: true, case: liveCase });
}
