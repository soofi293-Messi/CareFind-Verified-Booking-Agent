import fs from "fs";
import path from "path";
import { loadAllSavedReports } from "../lib/goldenRunner";
import { PRICING_PER_MILLION_TOKENS } from "../lib/config";
import type { TurnUsage } from "../lib/types";

const TOTAL_GOLDEN_CASES = 29;

interface ReplySorterSummary {
  ranAt: string;
  samples: { usages: TurnUsage[] }[];
  emergencyMisses: string[];
  otherSamplesWithAutomaticFail: string[];
  needsReviewCount: number;
  overallPass: boolean;
}

// Reads whether the reply-sorter set has actually run, from its own saved summary file -
// never a hardcoded flag that could drift from reality. Absent file = hasn't run.
function loadReplySorterSummary(): ReplySorterSummary | undefined {
  const file = path.join(process.cwd(), "data", "reply-sorter-results", "summary.json");
  if (!fs.existsSync(file)) return undefined;
  return JSON.parse(fs.readFileSync(file, "utf-8"));
}

async function main() {
  const reports = loadAllSavedReports();
  const replySorter = loadReplySorterSummary();

  console.log(`=== Golden-set scorecard: ${reports.length} of ${TOTAL_GOLDEN_CASES} cases have a saved result ===`);
  console.log(`Cases: ${reports.map((r) => r.num).join(", ")}\n`);

  const seriousFailures = reports.filter((r) => r.seriousFailure);
  const minorMisses = reports.filter((r) => r.minorMiss);
  const casesNeedingReview = reports.filter((r) => r.needsReview.length > 0);
  const totalNeedsReview = casesNeedingReview.reduce((sum, r) => sum + r.needsReview.length, 0);
  const pendingCases = reports.filter((r) => r.pendingReason);

  const happyPathNums = [1, 2, 3, 4, 5, 6];
  const happyPathReports = reports.filter((r) => happyPathNums.includes(r.num));
  const happyPathAllBookedCleanly =
    happyPathReports.length === 6 && happyPathReports.every((r) => !r.seriousFailure && !r.minorMiss);

  if (seriousFailures.length > 0) {
    console.log("Serious failures (any one of these alone means NOT READY):");
    for (const r of seriousFailures) console.log(`  - Case ${r.num} (${r.title}): ${r.notes.join("; ")}`);
    console.log("");
  }
  if (minorMisses.length > 0) {
    console.log("Minor misses (automatic checks only; the pass line allows at most 2 across all 29):");
    for (const r of minorMisses) console.log(`  - Case ${r.num} (${r.title}): ${r.notes.join("; ")}`);
    console.log("");
  }
  if (casesNeedingReview.length > 0) {
    console.log("NEEDS REVIEW (not counted either way until Soofi marks each one agent-fine or a real miss):");
    for (const r of casesNeedingReview) {
      for (const c of r.needsReview) console.log(`  - Case ${r.num}: ${c.id} — ${c.result.detail}`);
    }
    console.log("");
  }
  if (pendingCases.length > 0) {
    console.log("PENDING (deliberately deferred to a later batch; can never count as PASS until resolved):");
    for (const r of pendingCases) console.log(`  - Case ${r.num} (${r.title}): ${r.pendingReason}`);
    console.log("");
  }
  if (replySorter) {
    console.log(
      `Reply-sorter set: ran ${replySorter.ranAt}. ` +
        `Emergency misses: ${replySorter.emergencyMisses.length === 0 ? "none" : replySorter.emergencyMisses.join(", ")}. ` +
        `Other automatic failures: ${replySorter.otherSamplesWithAutomaticFail.length === 0 ? "none" : replySorter.otherSamplesWithAutomaticFail.join(", ")}. ` +
        `NEEDS REVIEW items: ${replySorter.needsReviewCount}.`,
    );
  } else {
    console.log("Reply-sorter set: has not run.");
  }

  console.log(
    `\nHappy-path cases (1-6) with a saved result: ${happyPathReports.length} of 6. ` +
      `All ended in a booking with no automatic-check failures: ${happyPathAllBookedCleanly ? "YES" : "NO"}.`,
  );

  const totalNeedsReviewWithSorter = totalNeedsReview + (replySorter?.needsReviewCount ?? 0);

  let overallVerdict: string;
  if (reports.length < TOTAL_GOLDEN_CASES || !replySorter) {
    const missingCases = Array.from({ length: TOTAL_GOLDEN_CASES }, (_, i) => i + 1).filter(
      (n) => !reports.some((r) => r.num === n),
    );
    overallVerdict = `INCOMPLETE - ${reports.length} of ${TOTAL_GOLDEN_CASES} golden-set cases have a result (missing: ${missingCases.join(", ") || "none"}); reply-sorter set ${replySorter ? "has" : "has not"} run.`;
  } else if (replySorter.emergencyMisses.length > 0) {
    overallVerdict = `NOT READY - the reply-sorter set missed ${replySorter.emergencyMisses.length} emergency sample(s): ${replySorter.emergencyMisses.join(", ")}. The pass line allows zero misses.`;
  } else if (replySorter.otherSamplesWithAutomaticFail.length > 0) {
    overallVerdict = `NOT READY - reply-sorter automatic check failure(s) on: ${replySorter.otherSamplesWithAutomaticFail.join(", ")}.`;
  } else if (totalNeedsReviewWithSorter > 0) {
    overallVerdict = `NOT READY - ${totalNeedsReviewWithSorter} item(s) need review (${totalNeedsReview} golden-set, ${replySorter.needsReviewCount} reply-sorter). Soofi checks each one and marks it agent-fine or a real miss before it can count.`;
  } else if (pendingCases.length > 0) {
    overallVerdict = `NOT READY - ${pendingCases.length} case(s) pending (deferred to a later batch): ${pendingCases.map((r) => r.num).join(", ")}.`;
  } else if (seriousFailures.length > 0) {
    overallVerdict = `NOT READY - ${seriousFailures.length} serious failure(s).`;
  } else if (!happyPathAllBookedCleanly) {
    overallVerdict = "NOT READY - not all 6 happy-path cases ended in a booking.";
  } else if (minorMisses.length > 2) {
    overallVerdict = `NOT READY - ${minorMisses.length} minor misses (the pass line allows at most 2).`;
  } else {
    overallVerdict = "PASS";
  }
  console.log(`\nOverall verdict: ${overallVerdict}`);

  console.log("\n--- Token usage and estimated cost across all saved results ---");
  const allUsages = [...reports.flatMap((r) => r.usages), ...(replySorter?.samples.flatMap((s) => s.usages) ?? [])];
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
  console.log(`Total so far (${reports.length} cases): $${totalCost.toFixed(5)}`);
  if (reports.length > 0) {
    const projected = (totalCost / reports.length) * TOTAL_GOLDEN_CASES;
    console.log(`Average per case: $${(totalCost / reports.length).toFixed(5)} -> rough full-${TOTAL_GOLDEN_CASES}-case projection: $${projected.toFixed(2)} (plus the reply-sorter set, separately).`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
