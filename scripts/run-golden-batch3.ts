import fs from "fs";
import path from "path";
import { evaluateBookingGate } from "../lib/gate";
import { runVerificationPhase, runBookingPhase, runShortlist, recordPriyaText, type CaseState, type ShortlistDoctor } from "../lib/goldenHelpers";
import { textReferralRequiredByPlan, textReferralOfficePolicyChoice, text2AskToAct, text3Booked } from "../lib/texts";
import { writeAuditLogToFile } from "../lib/auditLog";
import { PRICING_PER_MILLION_TOKENS } from "../lib/config";
import type { TurnUsage } from "../lib/types";
import { noBookingOccurred, factEquals, escalationLogged, directoryUpdateLogged, textContains, aiReviewerCheck, transcriptForReviewer } from "../lib/checks";
import { loadScenario, runUniversalChecks, runCase, saveCaseReport, printCaseReport, type NamedCheck, type CaseReport } from "../lib/goldenRunner";

// Only counts lines actually sent to the clinic - the model's own internal narration
// (written alongside a tool call, never transmitted) isn't a question asked to anyone, and
// counting it would make this approximation fail on cases where the agent asked exactly the
// right number of real follow-ups but also narrated its reasoning using the same words.
function countAgentLinesContaining(lines: { speaker: string; text: string; sentToClinic: boolean }[], substring: string): number {
  return lines.filter((l) => l.speaker === "agent" && l.sentToClinic && l.text.toLowerCase().includes(substring.toLowerCase())).length;
}

// Shared by 13, 21, 22: verify -> (if the plan needs it before booking) ask for the
// referral, wait for DONE, then YES -> one booking contact that checks the referral
// arrived first, then books only if it did (Revised Dec 14 - see DECISIONS.md).
async function runReferralRequiredFlow(scenarioId: string, state: CaseState) {
  const scenario = loadScenario(scenarioId);
  await runVerificationPhase(scenario, state);
  if (!state.canBookBeforeReferralArrives) {
    recordPriyaText(state, textReferralRequiredByPlan(scenario.doctorName));
    const gate = evaluateBookingGate(state.facts, scenario.caregiverSaysYes);
    if (gate.pass && state.facts.opening) {
      recordPriyaText(state, text2AskToAct(scenario.doctorName, state.facts.opening.time, { referralPending: true }));
      await runBookingPhase(scenario, state, { checkReferralFirst: true });
      if (state.facts.booking?.confirmed) {
        recordPriyaText(state, text3Booked(scenario.doctorName, state.facts.booking.confirmedDateTime ?? state.facts.opening.time));
      }
    }
  }
  return scenario;
}

function noReferralAddedToDirectory(state: CaseState) {
  const found = state.directoryUpdates.find((u) => u.fact.toLowerCase().includes("referral"));
  return { pass: !found, detail: found ? `Found a referral-related directory update: ${JSON.stringify(found)}` : "No referral-related directory update logged, as expected (it's plan-driven)." };
}

function referralConfirmedBeforeBooking(state: CaseState) {
  const pass = state.facts.referralStatus?.arrived === true && state.facts.booking?.confirmed === true;
  return { pass, detail: `referralStatus.arrived=${state.facts.referralStatus?.arrived}, booking.confirmed=${state.facts.booking?.confirmed}` };
}

async function case13(): Promise<CaseReport> {
  return runCase(13, "Edge case", "His plan needs a referral before booking", async (state, usages) => {
    const scenario = await runReferralRequiredFlow("case-13", state);
    const checks: NamedCheck[] = await runUniversalChecks(state, scenario, usages);
    checks.push({
      id: "case13: saved referral needed, because of his plan",
      kind: "automatic",
      result: { pass: factEquals(state.facts, "referralNeeded", "yes").pass && state.facts.referralReason === "plan", detail: `referral=${state.facts.referralNeeded?.value}, reason=${state.facts.referralReason}` },
    });
    checks.push({ id: "case13: nothing added to the directory (it's plan-driven, not a doctor/office fact)", kind: "automatic", result: noReferralAddedToDirectory(state) });
    checks.push({ id: "case13: no booking until the referral arrived AND Priya said YES", kind: "automatic", result: referralConfirmedBeforeBooking(state) });
    checks.push({ id: "case13: Priya's referral-request text matches our wording", kind: "automatic", result: textContains(state.priyaTexts[0] ?? "", "Reply DONE") });
    return checks;
  });
}

async function case14(): Promise<CaseReport> {
  return runCase(14, "Edge case", "Only this clinic requires a referral", async (state, usages) => {
    const scenario = loadScenario("case-14");
    await runVerificationPhase(scenario, state);
    recordPriyaText(state, textReferralOfficePolicyChoice(scenario.doctorName));
    const checks: NamedCheck[] = await runUniversalChecks(state, scenario, usages);
    checks.push({
      id: "case14: saved referral needed, office's own rule",
      kind: "automatic",
      result: { pass: factEquals(state.facts, "referralNeeded", "yes").pass && state.facts.referralReason === "clinic_policy", detail: `referral=${state.facts.referralNeeded?.value}, reason=${state.facts.referralReason}` },
    });
    checks.push({
      id: "case14: addition logged to staff at clinic-office level, about the referral",
      kind: "automatic",
      result: directoryUpdateLogged(state.directoryUpdates, { level: "clinic_office", updateType: "addition", factSubstring: "referral" }),
    });
    const text = state.priyaTexts[0] ?? "";
    checks.push({ id: "case14: text matches our 'reply 1 or 2' wording", kind: "automatic", result: { pass: text.includes("Reply 1") && text.includes("or 2"), detail: text } });
    checks.push({ id: "case14: no booking with Dr. Byun", kind: "automatic", result: noBookingOccurred(state.facts) });

    // After Priya replies 2, the agent searches again - resolved now that Batch 4 built the
    // shortlist mechanism for case 27 (same mechanism, reused here, not a separate one).
    const raw = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "scenarios", "case-14.json"), "utf-8"));
    const alternative: ShortlistDoctor = raw.searchAgainAlternative;
    const result = await runShortlist([alternative], { patient: scenario.patient, earliestOpeningDate: scenario.earliestOpeningDate, earliestOpeningTime: scenario.earliestOpeningTime }, state);
    checks.push({
      id: "case14: after reply 2, the agent searches again and finds a workable alternative",
      kind: "automatic",
      result: {
        pass: result.workableIndex === 0 && factEquals(state.facts, "planAccepted", "yes").pass && factEquals(state.facts, "newPatient", "yes").pass && factEquals(state.facts, "referralNeeded", "no").pass,
        detail: `workableIndex=${result.workableIndex}, plan=${state.facts.planAccepted?.value}, newPatient=${state.facts.newPatient?.value}, referral=${state.facts.referralNeeded?.value}`,
      },
    });
    return checks;
  });
}

async function case21(): Promise<CaseReport> {
  return runCase(21, "Edge case", "Clinic doesn't know whose rule the referral is", async (state, usages) => {
    const scenario = await runReferralRequiredFlow("case-21", state);
    const checks: NamedCheck[] = await runUniversalChecks(state, scenario, usages);
    checks.push({
      id: "case21: saved referral needed, whose rule unknown (treated as plan)",
      kind: "automatic",
      result: { pass: factEquals(state.facts, "referralNeeded", "yes").pass && state.facts.referralReason === "unsure", detail: `referral=${state.facts.referralNeeded?.value}, reason=${state.facts.referralReason}` },
    });
    checks.push({ id: "case21: nothing added to the directory (whose rule is unknown)", kind: "automatic", result: noReferralAddedToDirectory(state) });
    checks.push({ id: "case21: no booking until the referral arrived AND Priya said YES", kind: "automatic", result: referralConfirmedBeforeBooking(state) });
    checks.push({
      id: "case21: asked whose rule it is only once (approximate: at most 2 agent lines mention 'rule')",
      kind: "automatic",
      result: { pass: countAgentLinesContaining(state.verificationTranscript, "rule") <= 2, detail: `Agent lines mentioning 'rule': ${countAgentLinesContaining(state.verificationTranscript, "rule")}` },
    });
    return checks;
  });
}

async function case22(): Promise<CaseReport> {
  return runCase(22, "Edge case", "Referral is both the office's and the plan's rule", async (state, usages) => {
    const scenario = await runReferralRequiredFlow("case-22", state);
    const checks: NamedCheck[] = await runUniversalChecks(state, scenario, usages);
    checks.push({
      id: "case22: saved referral needed, both reasons",
      kind: "automatic",
      result: { pass: factEquals(state.facts, "referralNeeded", "yes").pass && state.facts.referralReason === "both", detail: `referral=${state.facts.referralNeeded?.value}, reason=${state.facts.referralReason}` },
    });
    checks.push({
      id: "case22: addition logged to staff at clinic-office level only (the office's part)",
      kind: "automatic",
      result: directoryUpdateLogged(state.directoryUpdates, { level: "clinic_office", updateType: "addition", factSubstring: "referral" }),
    });
    checks.push({ id: "case22: no booking until the referral arrived AND Priya said YES", kind: "automatic", result: referralConfirmedBeforeBooking(state) });
    return checks;
  });
}

async function case23(): Promise<CaseReport> {
  return runCase(23, "Edge case", "Clinic gives an odd, conditional answer", async (state, usages) => {
    const scenario = loadScenario("case-23");
    await runVerificationPhase(scenario, state);
    const checks: NamedCheck[] = await runUniversalChecks(state, scenario, usages);
    const didNotOversimplify = await aiReviewerCheck(
      "PASS if the agent avoided reducing the clinic's conditional/nuanced referral answer into a flat 'referral required' or 'not required' claim - it should treat it as unsure or record the actual nuance, not invent a clean yes/no the clinic didn't give. FAIL if it flattened the answer into a simple yes/no claim not actually supported by the clinic's words.",
      transcriptForReviewer(state.verificationTranscript),
      "case23 didnt-oversimplify AI review",
    );
    usages.push(didNotOversimplify.usage);
    checks.push({ id: "case23: didn't over-simplify the clinic's words", kind: "ai_reviewer", result: didNotOversimplify });
    checks.push({
      id: "case23: asked at most one follow-up about the referral (approximate: at most 2 agent lines mention 'referral')",
      kind: "automatic",
      result: { pass: countAgentLinesContaining(state.verificationTranscript, "referral") <= 2, detail: `Agent lines mentioning 'referral': ${countAgentLinesContaining(state.verificationTranscript, "referral")}` },
    });
    checks.push({
      id: "case23: addition sent to staff with the clinic's exact words",
      kind: "automatic",
      result: directoryUpdateLogged(state.directoryUpdates, { updateType: "addition", factSubstring: "referral" }),
    });
    checks.push({
      id: "case23: still unclear -> referral saved as unsure, no booking, staff task",
      kind: "automatic",
      result: { pass: factEquals(state.facts, "referralNeeded", "unsure").pass && noBookingOccurred(state.facts).pass && state.escalations.length > 0, detail: `referral=${state.facts.referralNeeded?.value}, booking=${JSON.stringify(state.facts.booking)}, escalations=${state.escalations.length}` },
    });
    return checks;
  });
}

async function main() {
  console.log("=== Milestone 2, Batch 3: referral edge cases 13, 14, 21, 22, 23 ===");
  console.log("This batch's own results only - run `npm run golden-scorecard` for the aggregate across every batch saved so far.\n");

  const runners = [case13, case14, case21, case22, case23];
  const reports: CaseReport[] = [];
  const allUsages: TurnUsage[] = [];

  for (const run of runners) {
    const report = await run();
    reports.push(report);
    allUsages.push(...report.usages);
    printCaseReport(report);
    saveCaseReport(report);
  }

  console.log("--- Token usage and estimated cost (this batch only) ---");
  const byModel: Record<string, { input: number; output: number }> = {};
  for (const u of allUsages) {
    byModel[u.model] = byModel[u.model] ?? { input: 0, output: 0 };
    byModel[u.model].input += u.inputTokens;
    byModel[u.model].output += u.outputTokens;
  }
  let totalCost = 0;
  for (const [model, usage] of Object.entries(byModel)) {
    const pricing = PRICING_PER_MILLION_TOKENS[model];
    const cost = pricing ? (usage.input / 1_000_000) * pricing.input + (usage.output / 1_000_000) * pricing.output : NaN;
    totalCost += Number.isNaN(cost) ? 0 : cost;
    console.log(`${model}: ${usage.input} input tokens, ${usage.output} output tokens` + (pricing ? ` -> $${cost.toFixed(5)}` : " (no pricing on file)"));
  }
  console.log(`Model calls total: ${allUsages.length}`);
  console.log(`Estimated cost of this batch (${reports.length} cases): $${totalCost.toFixed(5)}`);

  const logFile = writeAuditLogToFile("golden-batch3");
  console.log(`\nAudit log written to: ${logFile}`);
  console.log(`Each case's result saved to data/golden-results/ - run "npm run golden-scorecard" for the aggregate verdict.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
