import { NextResponse } from "next/server";
import { loadLiveCase, saveLiveCase } from "@/lib/liveCase";

type StaffActionBody =
  // Resolving WITHOUT recording clinic answers - requires a reason (clinic closed, doctor
  // retired, etc.), per the Stitch design's "Required if resolving without answers".
  | { type: "escalation_resolve"; index: number; reason: string }
  // Logging the outcome of a "possible emergency" row's callback - a different, simpler
  // action than the generic form, since there's nothing to record about plan/referral.
  | { type: "escalation_outcome"; index: number; outcome: string }
  | { type: "correction"; index: number; action: "approved" | "rejected"; editedValue?: string };

const nowIso = () => new Date().toISOString();

export async function POST(req: Request) {
  const body = (await req.json()) as StaffActionBody;
  const liveCase = loadLiveCase();
  if (!liveCase) {
    return NextResponse.json({ ok: false, error: "No active case." }, { status: 404 });
  }

  if (body.type === "escalation_resolve") {
    liveCase.escalationResolutions[body.index] = { resolvedAt: nowIso(), reason: body.reason };
  } else if (body.type === "escalation_outcome") {
    liveCase.escalationResolutions[body.index] = { resolvedAt: nowIso(), outcome: body.outcome };
  } else {
    liveCase.correctionDecisions[body.index] = { action: body.action, editedValue: body.editedValue };
  }

  saveLiveCase(liveCase);
  return NextResponse.json({ ok: true, case: liveCase });
}
