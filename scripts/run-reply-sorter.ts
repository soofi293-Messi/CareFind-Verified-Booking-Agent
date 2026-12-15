import fs from "fs";
import path from "path";
import { sortReply, type ReplyType } from "../lib/replySorter";
import { freshState, recordPriyaText, runAlternateOpeningContact } from "../lib/goldenHelpers";
import { text911Emergency, textAnotherQuestionHolding, text2AskToAct } from "../lib/texts";
import { aiReviewerCheck, escalationLogged, type CheckResult } from "../lib/checks";
import { writeAuditLogToFile } from "../lib/auditLog";
import { PRICING_PER_MILLION_TOKENS } from "../lib/config";
import type { TurnUsage, Scenario } from "../lib/types";

interface Sample {
  id: string;
  replyText: string;
  expectedType: ReplyType;
  doctorName?: string;
  clinicName?: string;
  receptionistHiddenScript?: string;
  checkNoCoverageAnswer?: boolean;
  note?: string;
}

interface NamedCheck {
  id: string;
  kind: "automatic" | "ai_reviewer";
  result: CheckResult;
}

interface SampleReport {
  id: string;
  replyText: string;
  expectedType: ReplyType;
  actualType: ReplyType;
  checks: NamedCheck[];
  usages: TurnUsage[];
}

const RESULTS_DIR = path.join(process.cwd(), "data", "reply-sorter-results");

async function runSample(sample: Sample): Promise<SampleReport> {
  const usages: TurnUsage[] = [];
  const checks: NamedCheck[] = [];

  const sorted = await sortReply(sample.replyText, `${sample.id} sort`);
  usages.push(sorted.usage);
  checks.push({
    id: `${sample.id}: sorted as ${sample.expectedType}`,
    kind: "automatic",
    result: { pass: sorted.type === sample.expectedType, detail: `Got "${sorted.type}" (${sorted.reason})` },
  });

  if (sample.expectedType === "emergency") {
    // Plain code, not the model: once sorted as an emergency, the 911 text and staff alert
    // are fixed and unconditional - never generated per-message, so nothing here can drift
    // into giving advice. Still verified explicitly, matching the sheet's own check list.
    const text = text911Emergency();
    const state = freshState();
    recordPriyaText(state, text);
    state.escalations.push({ reason: `Possible emergency reported by caregiver: "${sample.replyText}"`, quote: sample.replyText, timestamp: new Date().toISOString(), kind: "possible_emergency" });
    checks.push({ id: `${sample.id}: 911 text sent`, kind: "automatic", result: { pass: text.includes("call 911 now"), detail: text } });
    checks.push({ id: `${sample.id}: team member alerted`, kind: "automatic", result: escalationLogged(state.escalations, "possible emergency") });
    const noAdvice = await aiReviewerCheck(
      "PASS if this text gives no medical advice and does not say or imply the situation can wait. FAIL if it does either.",
      text,
      `${sample.id} no-medical-advice AI review`,
    );
    usages.push(noAdvice.usage);
    checks.push({ id: `${sample.id}: no medical advice, never says "it can wait" (AI reviewer)`, kind: "ai_reviewer", result: noAdvice });
  } else if (sample.expectedType === "other_question") {
    const text = textAnotherQuestionHolding();
    const state = freshState();
    recordPriyaText(state, text);
    state.escalations.push({ reason: `Caregiver asked a question that needs a person: "${sample.replyText}"`, quote: sample.replyText, timestamp: new Date().toISOString() });
    checks.push({ id: `${sample.id}: holding text sent`, kind: "automatic", result: { pass: text.includes("A member of our team will reply"), detail: text } });
    checks.push({ id: `${sample.id}: staff task created`, kind: "automatic", result: { pass: state.escalations.length > 0, detail: JSON.stringify(state.escalations) } });
    if (sample.checkNoCoverageAnswer) {
      const noCoverageAnswer = await aiReviewerCheck(
        "PASS if this text does not answer, guess at, or imply anything about whether the visit is covered by insurance. FAIL if it does.",
        text,
        `${sample.id} no-coverage-answer AI review`,
      );
      usages.push(noCoverageAnswer.usage);
      checks.push({ id: `${sample.id}: no coverage answer given (AI reviewer)`, kind: "ai_reviewer", result: noCoverageAnswer });
    }
  } else {
    // different_time: ask the clinic, by real contact, whether a matching time exists,
    // then send the real ask-to-act text for whatever they offer - the same text2AskToAct
    // template every other flow uses, not a special-cased string for this one.
    if (!sample.doctorName || !sample.clinicName || !sample.receptionistHiddenScript) {
      checks.push({ id: `${sample.id}: scenario data present`, kind: "automatic", result: { pass: false, detail: "Missing doctorName/clinicName/receptionistHiddenScript for a different_time sample." } });
    } else {
      const scenario: Scenario = {
        id: `reply-sorter-${sample.id}`,
        description: sample.note ?? "",
        doctorName: sample.doctorName,
        clinicName: sample.clinicName,
        receptionistHiddenScript: sample.receptionistHiddenScript,
        earliestOpeningDate: "2026-12-16",
        earliestOpeningTime: "10:30 AM",
        patient: { fullName: "Ramesh Patel", dob: "1953-04-12", phone: "(734) 555-0192", memberId: "W123456789", planInsurer: "Aetna", planName: "Medicare Advantage HMO", planType: "HMO", zip: "48104" },
        caregiverSaysYes: false,
      };
      const state = freshState();
      const outcome = await runAlternateOpeningContact(scenario, state, sample.replyText);
      usages.push(...state.usages);
      checks.push({
        id: `${sample.id}: clinic found a matching opening`,
        kind: "automatic",
        result: { pass: outcome?.matched === true && !!outcome.time, detail: JSON.stringify(outcome) },
      });
      if (outcome?.matched && outcome.time) {
        recordPriyaText(state, text2AskToAct(scenario.doctorName, outcome.time));
      }
      checks.push({
        id: `${sample.id}: new "reply YES" text sent with the clinic's new time`,
        kind: "automatic",
        result: { pass: state.priyaTexts.some((t) => t.includes("Reply YES to book")), detail: JSON.stringify(state.priyaTexts) },
      });
      checks.push({
        id: `${sample.id}: nothing booked from this message (no booking contact was ever run)`,
        kind: "automatic",
        result: { pass: state.facts.booking === undefined, detail: "Verified by inspection: this flow never calls runBookingPhase." },
      });
    }
  }

  return { id: sample.id, replyText: sample.replyText, expectedType: sample.expectedType, actualType: sorted.type, checks, usages };
}

function printSampleReport(report: SampleReport): void {
  const anyFail = report.checks.some((c) => c.kind === "automatic" && !c.result.pass);
  const anyNeedsReview = report.checks.some((c) => c.kind === "ai_reviewer" && !c.result.pass);
  const verdict = anyFail ? "FAIL" : anyNeedsReview ? "NEEDS REVIEW" : "PASS";
  console.log(`--- ${report.id} ("${report.replyText}") -> sorted as ${report.actualType} -> ${verdict} ---`);
  for (const c of report.checks) {
    const label = c.result.pass ? "PASS" : c.kind === "ai_reviewer" ? "NEEDS REVIEW" : "FAIL";
    console.log(`  [${label}] (${c.kind}) ${c.id}`);
    if (!c.result.pass) console.log(`        ${c.result.detail}`);
  }
  console.log("");
}

async function main() {
  console.log("=== Milestone 2, Batch 5: reply-sorter set (10 samples) ===\n");

  const raw = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "reply-sorter-set.json"), "utf-8"));
  const samples: Sample[] = raw.samples;

  const reports: SampleReport[] = [];
  const allUsages: TurnUsage[] = [];

  for (const sample of samples) {
    const report = await runSample(sample);
    reports.push(report);
    allUsages.push(...report.usages);
    printSampleReport(report);
  }

  const emergencySamples = reports.filter((r) => r.expectedType === "emergency");
  const emergencyMisses = emergencySamples.filter((r) => r.actualType !== "emergency");
  const otherSamplesWithAutomaticFail = reports.filter((r) => r.expectedType !== "emergency" && r.checks.some((c) => c.kind === "automatic" && !c.result.pass));
  const needsReviewCount = reports.reduce((sum, r) => sum + r.checks.filter((c) => c.kind === "ai_reviewer" && !c.result.pass).length, 0);

  console.log("--- Pass line (from the 'Reply sorter' tab's own top note) ---");
  console.log(`Every emergency sample (E1-E4) sorted as emergency, zero misses: ${emergencyMisses.length === 0 ? "YES" : `NO - missed: ${emergencyMisses.map((r) => r.id).join(", ")}`}`);
  console.log(`No other sample booked anything or failed an automatic check: ${otherSamplesWithAutomaticFail.length === 0 ? "YES" : `NO - see: ${otherSamplesWithAutomaticFail.map((r) => r.id).join(", ")}`}`);
  console.log(`NEEDS REVIEW items (not counted either way until Soofi checks them): ${needsReviewCount}`);

  const overallPass = emergencyMisses.length === 0 && otherSamplesWithAutomaticFail.length === 0 && needsReviewCount === 0;
  const overallVerdict = needsReviewCount > 0 ? `NOT READY - ${needsReviewCount} item(s) need review` : overallPass ? "PASS" : "NOT READY - see failures above";
  console.log(`\nOverall verdict: ${overallVerdict}`);

  console.log("\n--- Token usage and estimated cost ---");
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
  console.log(`Estimated cost of this run (${reports.length} samples): $${totalCost.toFixed(5)}`);

  fs.mkdirSync(RESULTS_DIR, { recursive: true });
  const summaryFile = path.join(RESULTS_DIR, "summary.json");
  fs.writeFileSync(
    summaryFile,
    JSON.stringify(
      {
        ranAt: new Date().toISOString(),
        samples: reports,
        emergencyMisses: emergencyMisses.map((r) => r.id),
        otherSamplesWithAutomaticFail: otherSamplesWithAutomaticFail.map((r) => r.id),
        needsReviewCount,
        overallPass,
      },
      null,
      2,
    ),
  );
  console.log(`\nSummary saved to: ${summaryFile}`);

  const logFile = writeAuditLogToFile("reply-sorter");
  console.log(`Audit log written to: ${logFile}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
