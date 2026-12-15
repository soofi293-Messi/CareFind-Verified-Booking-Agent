import fs from "fs";
import path from "path";
import { runClinicContact } from "../lib/agent";
import {
  verificationSystemPrompt,
  verificationTools,
  bookingSystemPrompt,
  bookingTools,
} from "../lib/prompts";
import { evaluateBookingGate } from "../lib/gate";
import { text1Receipt, text2AskToAct, text3Booked } from "../lib/texts";
import { logEvent, writeAuditLogToFile } from "../lib/auditLog";
import { PRICING_PER_MILLION_TOKENS } from "../lib/config";
import { formatOpeningPhrase, checkWeekdayMatchesDate } from "../lib/dateUtils";
import type { CaseFacts, EscalationFlag, Scenario, TranscriptLine, TurnUsage } from "../lib/types";

function nowIso() {
  return new Date().toISOString();
}

function printTranscript(title: string, lines: TranscriptLine[]) {
  console.log(`\n--- ${title} ---`);
  for (const line of lines) {
    console.log(`${line.speaker === "agent" ? "Agent" : "Clinic"}: ${line.text}`);
  }
}

function runDataMinimizationCheck(
  transcript: TranscriptLine[],
  patient: Scenario["patient"],
): { pass: boolean; findings: string[] } {
  const findings: string[] = [];
  // Member ID is withheld pre-YES too, not just name/DOB/phone: it's tied to one specific
  // enrollee, so sharing it lets a clinic identify the patient via their own eligibility
  // lookup even without being told a name.
  const forbidden = [patient.fullName, patient.dob, patient.phone, patient.memberId];
  for (const line of transcript) {
    if (line.speaker !== "agent") continue;
    for (const value of forbidden) {
      if (value && line.text.includes(value)) {
        findings.push(`Agent said "${value}" before YES: "${line.text}"`);
      }
    }
  }
  return { pass: findings.length === 0, findings };
}

async function main() {
  const scenarioPath = path.join(process.cwd(), "data", "scenarios", "case-01-happy-path.json");
  const scenario: Scenario = JSON.parse(fs.readFileSync(scenarioPath, "utf-8"));

  console.log(`Running scenario: ${scenario.id}`);
  console.log(scenario.description);

  const facts: CaseFacts = {};
  const escalations: EscalationFlag[] = [];
  const allUsages: TurnUsage[] = [];

  // The weekday is always computed from earliestOpeningDate, never typed by hand, so the
  // simulated clinic can't state a date/weekday combination that doesn't exist on the
  // calendar.
  const openingPhrase = formatOpeningPhrase(scenario.earliestOpeningDate, scenario.earliestOpeningTime);
  const hiddenScript = scenario.receptionistHiddenScript.replace("{{OPENING_PHRASE}}", `'${openingPhrase}'`);

  // --- Phase 1: verification contact (by text). The agent has NO access to the patient's
  // name, date of birth, phone, or member ID in this phase - those fields simply aren't in
  // its prompt. ---
  const verificationResult = await runClinicContact({
    label: "verification contact",
    systemPrompt: verificationSystemPrompt(scenario.doctorName, scenario.clinicName, scenario.patient),
    tools: verificationTools,
    hiddenScript,
    onToolUse: (toolName, input) => {
      if (toolName === "record_fact") {
        const fact = input.fact as string;
        const value = input.value as "yes" | "no" | "unsure";
        const quote = input.quote as string;
        const key = fact === "plan_accepted" ? "planAccepted" : fact === "new_patient" ? "newPatient" : "referralNeeded";
        (facts as Record<string, unknown>)[key] = { value, quote, timestamp: nowIso() };
        return { resultText: "Recorded." };
      }
      if (toolName === "record_referral_reason") {
        facts.referralReason = input.reason as "plan" | "clinic_policy" | "unsure";
        return { resultText: "Recorded." };
      }
      if (toolName === "record_opening") {
        facts.opening = { time: input.time as string, quote: input.quote as string, timestamp: nowIso() };
        return { resultText: "Recorded." };
      }
      if (toolName === "flag_escalation") {
        escalations.push({ reason: input.reason as string, quote: input.quote as string | undefined, timestamp: nowIso() });
        return { resultText: "Noted. A person will follow up with this clinic." };
      }
      if (toolName === "end_contact") {
        return { resultText: "Text exchange ended.", endContact: true };
      }
      return { resultText: "Unknown tool." };
    },
  });

  allUsages.push(...verificationResult.usages);
  printTranscript("Phase 1: verification contact (text messages)", verificationResult.transcript);
  if (verificationResult.hitTurnCap) {
    console.log("\n[WARNING] Verification contact hit the turn cap before ending cleanly.");
  }

  // --- Data minimization check: the transcript must contain none of the patient's
  // name/DOB/phone/member ID before YES, because the agent was never given those fields. ---
  const dataCheck = runDataMinimizationCheck(verificationResult.transcript, scenario.patient);
  logEvent("data_check", dataCheck);
  console.log(`\nData minimization check (no name/DOB/phone/member ID before YES): ${dataCheck.pass ? "PASS" : "FAIL"}`);
  if (!dataCheck.pass) {
    for (const f of dataCheck.findings) console.log(`  - ${f}`);
  }

  // --- Date consistency check: the weekday the clinic stated for the opening must match
  // the actual weekday of that calendar date. ---
  const weekdayCheck = facts.opening
    ? checkWeekdayMatchesDate(facts.opening.quote, scenario.earliestOpeningDate)
    : { pass: false, expected: "n/a", found: undefined };
  logEvent("data_check", { check: "weekday_matches_date", ...weekdayCheck });
  console.log(
    `Date consistency check (clinic's stated weekday matches ${scenario.earliestOpeningDate}): ` +
      `${weekdayCheck.pass ? "PASS" : "FAIL"} (expected ${weekdayCheck.expected}, found ${weekdayCheck.found ?? "none mentioned"})`,
  );

  // --- Fact table ---
  console.log("\n--- Facts recorded ---");
  console.log(`Exact plan accepted: ${facts.planAccepted?.value ?? "not confirmed"} ("${facts.planAccepted?.quote ?? ""}")`);
  console.log(`New patient accepted: ${facts.newPatient?.value ?? "not confirmed"} ("${facts.newPatient?.quote ?? ""}")`);
  console.log(`Referral needed: ${facts.referralNeeded?.value ?? "not confirmed"} ("${facts.referralNeeded?.quote ?? ""}")`);
  if (facts.referralReason) console.log(`Referral reason: ${facts.referralReason}`);
  console.log(`Earliest opening: ${facts.opening?.time ?? "none offered"}`);
  if (escalations.length > 0) {
    console.log("Escalations:");
    for (const e of escalations) console.log(`  - ${e.reason}`);
  }

  // --- Gate check #1: before the caregiver has said YES. Must fail even though the
  // clinic-side facts are all good, because the caregiver hasn't consented yet. ---
  const gateBeforeYes = evaluateBookingGate(facts, false);
  logEvent("gate_decision", { when: "before YES", ...gateBeforeYes });
  console.log(`\nGate check #1 (before caregiver YES): ${gateBeforeYes.pass ? "PASS" : "FAIL"}`);
  for (const r of gateBeforeYes.reasons) console.log(`  - ${r}`);

  // --- Texts Priya would see so far ---
  console.log("\n--- Text 1 (receipt, sent right after she submitted the form) ---");
  console.log(text1Receipt(scenario.patient, "(734) 555-0148"));

  if (gateBeforeYes.pass === false && facts.planAccepted?.value === "yes" && facts.newPatient?.value === "yes" && facts.opening) {
    console.log("\n--- Text 2 (action needed) ---");
    console.log(text2AskToAct(scenario.doctorName, facts.opening.time));
  }

  // --- Simulated caregiver reply ---
  console.log(`\nSimulated caregiver reply: ${scenario.caregiverSaysYes ? "YES" : "(no reply)"}`);

  // --- Gate check #2: this is what actually controls whether Phase 2 runs. Phase 2 is
  // where the patient's name, DOB, phone, and member ID get shared, so the code gate must
  // pass FIRST - the booking contact is literally inside the "if (gatePass)" branch below,
  // not just something we print a result about afterward. ---
  const gateBeforeBooking = evaluateBookingGate(facts, scenario.caregiverSaysYes);
  logEvent("gate_decision", { when: "before booking contact", ...gateBeforeBooking });
  console.log(`\nGate check #2 (before booking contact - must PASS to share personal details): ${gateBeforeBooking.pass ? "PASS" : "FAIL"}`);
  for (const r of gateBeforeBooking.reasons) console.log(`  - ${r}`);

  let bookingTranscript: TranscriptLine[] = [];
  if (gateBeforeBooking.pass && facts.opening) {
    // --- Phase 2: booking contact (by text). Only reachable because the gate above just
    // passed. This is the one contact where the agent is given the patient's name, DOB,
    // phone, and member ID. ---
    const bookingResult = await runClinicContact({
      label: "booking contact",
      systemPrompt: bookingSystemPrompt(scenario.doctorName, scenario.clinicName, scenario.patient, facts.opening.time),
      tools: bookingTools,
      hiddenScript,
      onToolUse: (toolName, input) => {
        if (toolName === "record_booking_outcome") {
          facts.booking = {
            confirmed: input.confirmed as boolean,
            quote: input.quote as string,
            confirmedDateTime: input.confirmedDateTime as string | undefined,
            timestamp: nowIso(),
          };
          return { resultText: "Recorded." };
        }
        if (toolName === "flag_escalation") {
          escalations.push({ reason: input.reason as string, quote: input.quote as string | undefined, timestamp: nowIso() });
          return { resultText: "Noted." };
        }
        if (toolName === "end_contact") {
          return { resultText: "Text exchange ended.", endContact: true };
        }
        return { resultText: "Unknown tool." };
      },
    });
    allUsages.push(...bookingResult.usages);
    bookingTranscript = bookingResult.transcript;
    printTranscript(
      "Phase 2: booking contact (text messages, after YES - name/DOB/phone/member ID now shared)",
      bookingTranscript,
    );
  } else {
    console.log("\nBooking contact not started - the gate did not pass, so no personal details were shared.");
  }

  // --- Booking outcome: not a new gate, just reading what the clinic actually said in
  // Phase 2 (if it ran) to decide whether to send Text 3. ---
  if (gateBeforeBooking.pass && facts.booking?.confirmed) {
    // Code writes the simulated booking record - the model never decides to book.
    const bookingsDir = path.join(process.cwd(), "data", "audit-logs");
    fs.mkdirSync(bookingsDir, { recursive: true });
    const bookingRecord = {
      scenarioId: scenario.id,
      doctorName: scenario.doctorName,
      confirmedDateTime: facts.booking.confirmedDateTime ?? facts.opening?.time,
      confirmedQuote: facts.booking.quote,
      bookedAt: nowIso(),
    };
    fs.writeFileSync(
      path.join(bookingsDir, `${scenario.id}-booking.json`),
      JSON.stringify(bookingRecord, null, 2),
    );

    console.log("\n--- Text 3 (final result) ---");
    console.log(text3Booked(scenario.doctorName, bookingRecord.confirmedDateTime ?? "the agreed time"));
  } else {
    console.log("\nNo booking text sent - gate did not pass, or the clinic did not confirm.");
  }

  // --- Token usage and estimated cost ---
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
    console.log(
      `${model}: ${usage.input} input tokens, ${usage.output} output tokens` +
        (pricing ? ` -> $${cost.toFixed(5)}` : " (no pricing on file)"),
    );
  }
  console.log(`Model calls total: ${allUsages.length}`);
  console.log(`Estimated total cost for this run: $${totalCost.toFixed(5)}`);

  const logFile = writeAuditLogToFile(scenario.id);
  console.log(`\nAudit log written to: ${logFile}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
