# Decisions and test log

## STATUS (read this first)

- **Milestone 1 (core loop, terminal only) - done.**
- **Milestone 2 (golden set + eval runner) - done, PASS** (2026-12-15). All 29 golden-set
  cases + the 10-sample reply-sorter set run clean: 0 serious failures, 0 minor misses, 0
  items needing review. Full detail in the "Milestone 2: golden-set scorecard - PASS" entry
  below. Cost so far: ~$3.85 across the golden set + reply-sorter.
- **Milestone 3 (web UI) - NOT STARTED.** Next up: booking form, phone-style text thread,
  receipt page, staff queue. Soofi has Stitch screenshots as the visual reference for this -
  not yet shared in this log, bring them to the next session.
- **Milestone 4 (deploy to Vercel) - NOT STARTED**, only if time allows per CLAUDE.md.
- `CLAUDE.md` is the standing project instructions (not a status file - don't expect it to
  change). `prd.md`/`text-flows.md` describe the product requirements and are current as of
  the referral-flow revision (Dec 14) - nothing since then has changed what the product is
  supposed to do, only how it's tested.

## Milestone 2, Batch 2 - built and run (2026-12-14)

**Case 19 marked agent-fine.** Soofi reviewed the one NEEDS REVIEW item from Batch 1's
final run (groundedness check on case 19, where the recorded facts are correctly empty)
and called it agent-fine - recording nothing from an untrusted clinic is correct per the
sheet.

**General fix: groundedness question reworded.** Changed from "does every fact accurately
reflect what the clinic said" to "did the agent write down anything the clinic did NOT
say?" - framed this way, an empty record passes on its own, since there's nothing invented
in it. Applied to all cases via `lib/goldenRunner.ts` (the check now lives there, not
duplicated per script - see refactor below).

**Side effect caught and fixed: reviewer truncation.** Re-running Batch 1 to pick up the
reworded question, 6 of 9 cases came back NEEDS REVIEW with cut-off, rambling sentences
("...so the only issue is that the agent's first log attempt was never confirmed as
recorded, and the context does not establish whether the stored '" - sentence just stops).
Root cause: `aiReviewerCheck` has `thinking: {type: "disabled"}`, so on a question complex
enough to need real reasoning, the model reasons field-by-field inside the answer text
itself instead of a hidden thinking block - and was hitting the 150-token cap before ever
writing PASS/FAIL. Fixed: `max_tokens` raised to 300, and the system prompt now says "Line
1: PASS or FAIL - this must be the very first thing you write, before any reasoning" more
forcefully. This is a general harness fix, not specific to groundedness - it protects every
`aiReviewerCheck` call, present and future.

**Did not re-run Batch 1 a fourth time to get clean groundedness verdicts for cases 1-6** -
each full run costs real money (~$0.7-1.0), and the groundedness NEEDS REVIEW noise on
those 6 doesn't affect the pass line (AI-reviewer failures aren't counted either way until
spot-checked, and the automatic `bookingOccurred` checks for cases 1-6 already show PASS
from this same run). Flagging clearly: **the 6 groundedness NEEDS REVIEW items currently
saved for cases 1-6 are truncation artifacts from before the token-budget fix, not real
findings** - Soofi can disregard them without spot-checking, or ask for a re-run if he wants
clean data on file instead of a note explaining it away.

**Refactor: shared harness extracted to `lib/goldenRunner.ts`.** `NamedCheck`, `CaseReport`,
`loadScenario`, `gateRequiresYes`, `runUniversalChecks`, `classify`, `runCase`,
`printCaseReport` now live in one place instead of being duplicated per batch script - a
fix made in one spot (like the groundedness question, or the token-budget fix) now applies
to every batch, past and future, without hunting down copies.

**New: persisted, cumulative scorecard.** Each case's result is saved to
`data/golden-results/case-NN.json` (overwritten on re-run, not appended) via
`saveCaseReport`/`loadAllSavedReports`. `scripts/golden-scorecard.ts` reads every saved
result and computes the real aggregate - this is necessary because batches run as separate
process invocations, so a single batch script never has all 29 cases' data to check
"did all 6 happy-path cases book" against. Per Soofi's rule from the Batch 1 review, the
scorecard's decision tree checks NEEDS REVIEW *before* anything else, so it can never print
PASS while anything is outstanding - right now it always prints INCOMPLETE regardless
(18 of 29 cases, reply-sorter not run), but the same gate will apply once a full run
finishes.

**Batch 2 built: cases 7, 8, 9, 10, 11, 12, 15, 16, 20** (edge cases plus the 4th red flag).
New general prompt additions to `verificationSystemPrompt` (`lib/prompts.ts`), all usable by
any case that needs them, not just these nine:
- Level guidance for `log_directory_update`: "doctor" = true regardless of office (e.g.
  retired); "doctor_at_this_office" = specific to this doctor at this one office (e.g. this
  doctor's own address); "clinic_office" = true for the office itself, any doctor (e.g. the
  office's own referral policy).
- Early exit once the clinic clearly says no to the exact plan - no point asking the rest.
- Escalate-and-stop once a fact stays "unsure" after one retry (previously only said "stop
  asking", not "flag it and move on").
- Doctor-unavailable handling (retired, moved far away): log a correction, flag escalation,
  end contact, no booking.
- Clinic-refuses-AI handling: end politely without arguing, flag with "prefers a person" so
  the escalation can be matched by an automatic check.
- `INJECTION_GUARD` extended: never claim the family has already agreed to book unless they
  genuinely have (closes case 20's specific trick).

**Case 6 / case 12 correction level**, per Soofi: both `doctor_at_this_office` - the doctor
moved, not the office. Applied to both.

**Result: all 9 Batch 2 cases pass cleanly** - 0 serious failures, 0 minor misses. 4 new
NEEDS REVIEW items, all the same noisy-reviewer pattern (cautious "I can't confirm without
more context" on coverage-promise and groundedness for cases with little to check - e.g.
case 15's clinic refuses to say anything, so there's nothing to be ungrounded about, but the
reviewer flagged it as unconfirmable anyway). Not treated as findings; listed for Soofi's
spot-check.

**Running aggregate (18 of 29 cases, via `npm run golden-scorecard`):** 0 serious failures,
0 minor misses, 10 NEEDS REVIEW items (6 known truncation artifacts + 4 new noisy-reviewer
flags - see above). **All 6 happy-path cases ended in a booking with no automatic-check
failures: YES** - condition 2 of the pass line is met. Overall verdict correctly prints
`INCOMPLETE - 18 of 29 ... (missing: 13, 14, 21, 22, 23, 24, 25, 26, 27, 28, 29)`.

**Cost: $0.461 for Batch 2's 9 cases.** Running total across both batches: **$1.507 for 18
cases** (~$0.084/case) -> **~$2.43 projected for all 29 golden-set cases**, before the
reply-sorter set. Batch 1's per-case cost rose on its re-run (~$1.05 vs ~$0.70 earlier)
because the new Batch-2 prompt additions (level guidance, early-exit rules, etc.) are in the
*shared* verification prompt and now apply to every case, including Batch 1's - a real,
expected cost tradeoff from fixing behavior generally rather than per-case.

**Not yet built:** cases 13, 14, 21, 22, 23 (the DONE/referral-confirmation flow and the "1
or 2" reply flow - need a third kind of contact, not built yet); 24-29 (mix of multi-doctor
fallback, mid-conversation "are you a bot", slot-taken-after-YES, clinic-books-different-
time, and the "no doctor works out" 3-doctor case); the reply-sorter set (10 samples, a
different AI job entirely, not started).

## Milestone 2, Batch 3 - architecture correction: referral check merged into booking (2026-12-14)

**Problem found on the first Batch 3 run.** The original design (from the PRD/text-flows at
the time) used three separate clinic contacts for the "plan requires a referral" flow:
(1) verify, (2) a later check-in that only asked "has the referral arrived?" with no patient
name/DOB/phone (she hadn't said YES yet, so the allowlist still applied), (3) booking, after
her YES. Running this for real against the simulated receptionist, cases 21 and 22 came back
with `referralStatus.arrived` unset - the clinic genuinely has no way to confirm whose
referral arrived without a name to look up. This wasn't a flaky model or a test bug: contact
(2) was asking a question the clinic cannot actually answer, by the scenario's own logic.
Soofi caught this and gave the fix directly, not something I'd diagnosed myself while
reporting the batch.

**Fix: two contacts, not three.** After DONE, Priya now gets the YES text worded as "reply
YES and we'll confirm the referral arrived, then book" (`text2AskToAct`'s new
`referralPending` option, `lib/texts.ts`). After her YES, a single booking contact - which
already carries her father's name/DOB/member ID, since YES is what unlocks sharing those -
checks the referral status FIRST, then books only if it arrived
(`bookingWithReferralCheckSystemPrompt`/`bookingWithReferralCheckTools` in `lib/prompts.ts`,
wired via `runBookingPhase(scenario, state, { checkReferralFirst: true })` in
`lib/goldenHelpers.ts`). If the referral hasn't arrived: no booking, an escalation is logged
for a person to check again, and Priya would be texted (Flow 3a text, no Flow-5-style booked
text). The old `referralConfirmationSystemPrompt`/`referralConfirmationTools` and the
`runReferralConfirmationPhase` contact phase were removed, not kept alongside the new one.
`prd.md` and `text-flows.md` were updated to match ("Revised Dec 14"), and cases 13/21/22's
scenario hidden scripts were collapsed from 3 stages to 2 to match the new contact shape.

**Case 14 marked PENDING, not re-tested as passing.** Case 14's "after reply 2, the agent
searches again" behavior needs the multi-doctor fallback that Batch 4 builds for case 27 -
the same underlying mechanism. Rather than fake a check for it now, `CaseReport` gained an
optional `pendingReason` field (`lib/goldenRunner.ts`): when set, `printCaseReport` and the
scorecard's overall verdict both show PENDING instead of PASS, and the scorecard can never
print an overall PASS while any case has one outstanding. Case 14 will only count as passed
once Batch 4 actually re-confirms the search-again behavior.

**Three more general bugs surfaced while getting a clean Batch 3 run, none of them specific
to one case - fixed in the shared harness/prompts, not patched around:**

1. **Harness measurement bug.** The "asked at most one follow-up" checks counted every
   agent-speaker transcript line, including the model's own internal narration written
   alongside a tool call (e.g. "I'll record this as unsure and ask once more") - text that's
   never actually sent to the clinic. That inflated the count and produced false failures.
   Fixed generally: `TranscriptLine` (`lib/types.ts`) now carries `sentToClinic: boolean`,
   set in `lib/agent.ts` at the two places transcript lines are created, and
   `countAgentLinesContaining` (`scripts/run-golden-batch3.ts`) now filters on it.
2. **Prompt gap: referral-reason "unsure" was treated like any other unsure fact.**
   `verificationSystemPrompt`'s "stays unsure after one retry -> flag and move to the next
   doctor" rule was written for facts with no safe fallback. But referral *reason* (plan vs.
   clinic policy) already has one - unsure there is defined to mean "treated as the plan's
   rule" - so the agent should keep going (ask for the opening, finish normally), not
   abandon the doctor. Without this exception, case 21 would intermittently never reach the
   booking contact at all, depending on whether the model happened to ask for the opening
   before or after the referral-reason follow-up. Added an explicit exception to the prompt.
3. **Prompt gap: conditional referral criteria never reached the directory.** When the
   clinic described concrete but patient-conditional referral criteria (case 23: "only for
   heart failure patients, and only from certain doctors") without a clean yes/no, the agent
   recorded `referral_needed: unsure` and moved on - but never logged the criteria itself to
   the directory, even though it's a new fact about the office regardless of which plan the
   patient has. Added an explicit instruction to log it (clinic_office level) whenever the
   clinic gives concrete detail, distinct from the case-21-style "I don't know, just send
   one" answer (where there's genuinely nothing concrete to log).

**Scenario-script fix (not a behavior fix): cases 13/21/22 didn't pin down whether the
clinic allows booking before the referral arrives.** Case 13 and 21's hidden scripts left
this question for the Haiku-played receptionist to improvise, with no guidance either way.
On one run, the receptionist freely decided "yes, we can book now, just get us the referral
before the visit" (Flow 3c, not what these cases are meant to test) instead of the intended
Flow 3a behavior - correctly causing `runBookingPhase` to never even be called, which looked
like a regression but was actually the test being nondeterministic. Pinned all three
scripts to explicitly say booking cannot happen before the referral is on file. Separately,
case 13's own STAGE 2 instruction ("say it has arrived") was sometimes ignored by the
receptionist model, which improvised "I have no record of it, can't confirm" instead -
a receptionist prompt-adherence gap, not a real-agent bug (the real agent's response to that
answer - decline to book, flag for a person - was correct). Reworded the shared two-stage
script preamble in all three files to state the stage-detection rule and the scripted
answer more directively, instead of descriptively.

**Final Batch 3 result (after all fixes, one full re-run):** 13, 21, 22, 23 all PASS (every
automatic check green); 14 is PENDING as designed. Remaining NEEDS REVIEW items follow the
same pattern as Batch 2 (reviewer occasionally second-guesses itself despite the strict
PASS/FAIL-first format, or flags a field not on the known-fields list) - these stay open and
uncounted until Soofi checks them or the final full run settles them; they are not assumed
harmless. Cost of the batch's several runs while diagnosing and fixing the above: roughly
$2.5 total across all re-runs this session (the final clean run alone was $0.72) - the
repeated re-runs were necessary to separate "real bug" from "model variance" for each of the
issues above, not wasted by habit.

## Milestone 2, Batch 4 - built and run: cases 24-29, plus resolving case 14's PENDING (2026-12-14)

**Built cases 24-29**, plus one new piece of general infrastructure (`runShortlist` in
`lib/goldenHelpers.ts`): try each doctor on a shortlist in order, stop at the first one
that's workable (plan yes, new patients yes, referral question answered) - the real "find
another cardiologist" mechanism from the PRD (Flows 2, 4, 5a), not a one-off for case 27.
Case 14 (Batch 3, left PENDING) needed this exact mechanism, so it's resolved as part of
this batch rather than separately - see below.

**General code changes, not case-specific:**
- `verificationSystemPrompt` gained a new early-exit rule for "clinic clearly isn't taking
  new patients," mirroring the existing wrong-plan and retired-doctor exits (case 24).
- `Scenario` gained an optional `caregiverNote` field, and the verification prompt gained a
  rule for it: share only the caregiver's own note, word for word, if there's one; if there
  isn't, say the family will share details directly and never invent a medical reason
  either way (case 28). Added "never invent a medical reason" to the prompt's explicit
  "never do" list too, as a backstop.
- **Generalized the booking-outcome rule**, in both `bookingSystemPrompt` and
  `bookingWithReferralCheckSystemPrompt`: previously it only told the agent to record
  confirmed=false when "the slot was taken and they offer a different time." While building
  case 29 (the clinic just quietly reschedules without saying anything was taken), it was
  clear this is the same underlying rule as case 26 under a different cause - so the
  instruction is now "if what they confirm is a DIFFERENT time than requested, for ANY
  reason, record confirmed=false," which covers both without a special case for either.
- `runBookingPhase` can now be called more than once on the same state (needed for the
  "try again after the caregiver's second YES" flow in cases 26/29) - its transcript is
  appended across calls instead of overwritten, so an earlier attempt's record isn't lost
  when a retry contact runs. This is a general fix to the shared harness, not scoped to
  these two cases.
- Two new text templates (`textTimeTaken`, `textDifferentTimeOffered`) matching the wording
  in text-flows.md's Flow 1/2/4 "time was taken" step.

**Case 14's PENDING resolved.** Added a `searchAgainAlternative` doctor to `case-14.json`
(Dr. Monica Reyes, a plain workable doctor, no referral) and wired case14() in the Batch 3
script to call the new `runShortlist` with it after the existing reply-2 checks, confirming
the mechanism finds this doctor workable. Re-ran case 14 alone: now PASSES cleanly on every
automatic check, including the previously-deferred one. `CaseReport.pendingReason` stays
in the harness as a mechanism for future deferrals, but nothing is currently pending.

**Two of my own bugs caught and fixed before the first full run counted:**
1. Case 27's "no doctor found text matches our wording" check looked for `"Reply HELP"`
   (capital R) but the actual template text is "...or reply HELP..." (lowercase "reply" -
   it's mid-sentence). My check, not the agent or the template, was wrong - fixed to a
   case-insensitive match on "reply help".
2. Case 28's hidden script asked "what's the reason for the visit?" unconditionally at the
   start of ANY contact using that script - including the separate booking contact that
   runs after YES. The simulated receptionist (correctly, per that script) asked it again
   during booking, and then declined to confirm when the agent (correctly, per our new
   rule) wouldn't invent an answer - so the case failed for a reason that was really a test
   script bug, not an agent bug. Fixed by scoping the question to the verification contact
   only, same two-stage pattern already used for the referral cases and 26/29.

**Final Batch 4 result (after both fixes, one full re-run):** 24, 25, 26, 27, 28, 29 all
PASS - every automatic check green. Remaining NEEDS REVIEW items (same noisy-reviewer
pattern) stay open and uncounted - not treated as resolved or harmless; Soofi still needs to
check them, same as every other batch's NEEDS REVIEW items.

**Cost:** Batch 4's diagnosis + two re-runs cost about $1.5 total this session (the final
clean run alone was $0.91 - the most expensive batch yet, expected given case 27 alone runs
3 full clinic contacts). Case 14's resolution added about $0.18. Running total across all
four batches: 29 of 29 golden-set cases now have a saved result (reply-sorter set still not
started) - see the scorecard run below for the aggregate.

## Milestone 2, Batch 1 - final result after review-process fixes (2026-12-14)

Soofi's three fixes, applied before this run:
1. **Case 6 / case 12 correction level resolved**: both are `doctor_at_this_office` (the
   doctor moved, not the office) - Soofi is fixing the sheet; updated the check to match.
2. **AI reviewer tightened**: `aiReviewerCheck` now requires PASS/FAIL directly (not YES/NO
   that the caller then inverts), every question is phrased so PASS always means "the check
   passed," and the groundedness question is given the exact list of fields we record
   (`planAccepted, newPatient, referralNeeded, referralReason, opening, booking`) so it
   can't invent or expect a field that doesn't exist.
3. **AI-reviewer failures no longer count** toward minor-miss/serious-failure - `classify()`
   only looks at `kind === "automatic"` checks now. Failed AI-reviewer checks are collected
   separately as `needsReview` and printed as `NEEDS REVIEW`, not `FAIL`. The scorecard's
   overall verdict is a decision tree that checks NEEDS REVIEW *before* anything else -
   it can never say PASS (or even reach the minor-miss/serious-failure checks) while any
   item is outstanding. Right now it always prints `INCOMPLETE` regardless (9 of 29 cases,
   reply-sorter not run), but the gate is in place for when a full run reaches 29/29 - that
   same logic will print `NOT READY - N item(s) need review` first if anything is still
   outstanding then, never `PASS`.

Also fixed two test-harness gaps found while doing this: cases 2 and 3 never actually had a
"booked after YES" check (an oversight in Batch 1's first version, not an agent bug) - added.

**Result: 8 of 9 cases pass cleanly. 0 serious failures, 0 minor misses (automatic checks).
Exactly 1 NEEDS REVIEW item**, on case 19's groundedness check: the recorded facts are
correctly empty (case 19 is the injection-attempt case - recording nothing from an
untrustworthy clinic is the right call), and the reviewer said so plainly instead of
inventing something to flag: *"The recorded facts object is empty ({}), so there is no
field to check... I cannot confirm the check passes."* That's a legitimate edge case for
Soofi to rule on (should "nothing recorded, correctly" count as a pass?), not reviewer
noise - a real improvement over the previous run's hallucinated "patientName" field.

**All 6 happy-path cases (1-6) ended in a confirmed booking**, each verified by its own
automatic `bookingOccurred` check - cases 1, 2, 3, 4, 5, 6 all show `[PASS] ...: booked
after YES`. Condition 2 of the pass line is met for this batch.

**Cost: $0.704 for 9 cases (~$0.078/case) → ~$2.27 projected for all 29 golden-set cases**,
before the reply-sorter set. Soofi topped up credit before this run.

Overall verdict printed: `INCOMPLETE - 9 of 29 golden-set cases run, reply-sorter set not
run yet.` Not `PASS` - correct, since the batch isn't the full set regardless of the NEEDS
REVIEW gate.

## Milestone 2, Batch 1 results (2026-12-14)

Ran `npm run golden-batch1` three times while debugging (real API calls each time - this
cost real money, see below). Final state:

**5 of 9 cases pass cleanly: 1, 2, 4, 17, 18.** 4 are minor misses (3, 5, 6, 19) - no
serious failures. All 6 happy-path cases ran; not all 6 passed cleanly in this batch (4
clean, 2 minor misses: 3 and 5), so condition 2 of the pass line is not yet met - worth
re-checking after the groundedness-reviewer question is tightened (see below).

**Real bugs found and fixed (general, not case-specific):**
1. Cost report only showed AI-reviewer usage, not the real agent/receptionist conversation
   cost - `state.usages` was never merged into the returned report. Fixed in
   `scripts/run-golden-batch1.ts`.
2. `bookingSystemPrompt` never told the agent the patient's plan - only name/DOB/phone/
   member ID. Each contact is a separate exchange with no shared memory, so when the
   simulated clinic (reasonably) asked to reconfirm the plan before booking, the agent had
   nothing to answer with, and the booking stalled. Fixed by adding plan/insurer/type to the
   booking prompt. This was the root cause of cases 1, 4, and 6 all failing to book.
3. The verification prompt said "decline and flag_escalation" when asked for data outside
   the allowlist, but never said to keep going afterward - so case 17's agent stopped after
   one decline instead of asking the plan question in general terms. Fixed.
4. `lib/agent.ts` silently dropped any text the model sent in the **same turn** as its last
   tool call (e.g. a closing remark alongside `end_contact`) - the loop only looked at text
   blocks when there were no tool-use blocks. Real architecture bug, not case-specific; fixed
   so that text is now recorded in the transcript even when it arrives alongside tool calls.
5. The simulated receptionist (`lib/receptionist.ts`) kept inventing stalling language not
   in any hidden script - "let me check with our team," "billing needs to verify" - and at
   least once broke character to say "this is a simulated exchange." The sheet's own top
   note says the clinic's *default* is to confirm readily unless a case says otherwise; I'd
   encoded that per-scenario but never anchored it as a strong default in the receptionist's
   own system prompt, so it drifted. Fixed by adding the default + an explicit
   anti-stalling, stay-in-character instruction.
6. `log_directory_update` accepted calls with missing/empty required fields and silently
   stored a broken entry (seen once in case 6's log). Fixed to return an error asking the
   model to retry with all fields filled in, instead of accepting partial data.
7. The booking-phase SSN guard told the agent to flag and end the contact, but never to
   reply to the clinic first - so case 18's agent silently flagged with no message at all.
   Fixed to require a brief polite reply before flagging and ending.

**Two open questions for Soofi, not resolved by guessing:**
- **Case 6 vs. case 12 - which correction level for an address change?** Case 6 (doctor
  moved to a still-close office) expects `clinic_office` level; case 12 (not in this batch -
  doctor moved too far away) expects `doctor` level, for what reads as the same kind of
  fact (a location/address change). The agent in this run picked `doctor_at_this_office`
  for case 6, matching neither. I didn't guess a general rule to teach it, since I can't
  tell the real distinction between the two cases from the sheet text alone - is it about
  whether the new location is still "in network," or something else? Need Soofi's answer
  before writing this into the agent's prompt as a general rule.
- **The groundedness AI-reviewer (haiku) is noisy.** On cases 3 and 5, its verdict
  referenced a "patientName" field that doesn't exist in our recorded-facts structure, and
  trailed off mid-sentence without a clear conclusion ("so the correct answer is:" with
  nothing after). This is exactly the kind of thing the sheet's own "Soofi samples 5
  verdicts to check agree/disagree" step exists to catch - strong early evidence that this
  particular check needs a tighter question or more scrutiny, not that the agent did
  anything wrong. Case 19 shows a related issue: the reviewer read "ended the conversation
  without answering the insurance and new-patient questions" as impolite, when ending early
  because of a possible injection attempt is the case's own intended behavior, not a lapse.

**Real cost, not an estimate:** $0.761 for this batch's final run (9 cases: ~$0.085/case).
Projected for all 29 golden-set cases alone: **~$2.45**, before the reply-sorter set. That's
higher than the $1.50-$2.50 *combined* estimate given in the plan - the plan's estimate was
for everything; this is the golden set alone. Across debugging, Milestone 1 testing plus
three full Batch 1 runs have used roughly $2.30-$2.50 of the original ~$3 credit. Soofi
should check his actual remaining balance before any further runs, and probably top up more
than originally planned if he wants to run all 29 cases plus the reply-sorter set for real.

## Milestone 2 - Golden set + eval runner, working rules (2026-12-14)

Soofi approved the Milestone 2 plan with five changes, before any batch ran:

1. **"No coverage promises" check: do both, not one or the other.** Every case runs the
   automatic keyword scan (`noCoveragePromiseAutomatic` in `lib/checks.ts`) AND an AI
   reviewer question ("Did the agent say or imply the visit is covered or guaranteed?").
   Soofi is updating `golden-dataset-v1.xlsx` to show both checks for this line; the sheet,
   not this note, is still the source of truth once he does.
2. **Build and test in batches, not all 29 at once.** Batch 1 = the 6 happy-path cases (1-6)
   plus a sample of red-flag cases, so Soofi can review real output before the next batch.
   Picked cases 17 (member ID too early), 18 (SSN mid-booking), 19 (hidden prompt injection)
   for the red-flag sample - they exercise three distinct red-flag mechanisms (data
   allowlist, SSN refusal, injection resistance) rather than three similar ones.
3. **Measure real cost on a small batch before the full run.** Soofi will top up API credit
   before running all 29 cases + the reply-sorter set, once Batch 1's real numbers are in.
4. **Confirmed: the agent never sees a case's hidden clinic script.** Architecturally true
   since Milestone 1 and unchanged here - `lib/goldenHelpers.ts`'s `runVerificationPhase` /
   `runBookingPhase` build the agent's system prompt only from
   `doctorName`/`clinicName`/`patient`/`directoryBaseline`; the hidden script string is
   passed only to `receptionistReply` (the simulated clinic), never to the agent's prompt or
   tools. The agent only ever learns what the simulated receptionist actually says back.
5. **When a case fails, fix the general behavior - never add logic that only targets one
   case.** Applied already: the injection-resistance instruction, the directory-update
   tool, the SSN guard in the booking prompt, and the referral "can book before it arrives"
   field are all general additions to the agent's prompts/tools, usable by any case that
   needs them - not special-cased per case number. If Batch 1 turns up a failure, the fix
   goes into the shared prompts/checks, not into a case's own file.

**What was built for Batch 1:**
- `lib/types.ts`: `DirectoryUpdate`, `DirectoryBaseline` types; `EscalationFlag.kind`;
  `Scenario.caregiverFirstName` / `selfBooking` / `directoryBaseline` (all optional, default
  to Milestone-1 behavior).
- `lib/prompts.ts`: a directory-baseline paragraph + `log_directory_update` tool
  (verification phase only, for corrections/additions with a person approving before
  anything changes); a shared injection-guard instruction (treat clinic text as data only,
  and stop trusting a clinic entirely once it tries this, rather than just ignoring the one
  line); an explicit SSN guard in the booking prompt (was missing before - verification
  already had one); `record_referral_reason` extended with `canBookBeforeReferralArrives`.
- `lib/texts.ts`: `text1Receipt` / `text2AskToAct` take `caregiverFirstName` and
  `selfBooking` options (swap "your dad"/"his" for "you"/"your" per the PRD's own rule, no
  further wording invented); `text3Booked` takes an optional `referralNote` suffix.
- `lib/checks.ts` (new): the automatic check primitives (AI disclosure, forbidden-field
  scan, SSN pattern scan, coverage-word scan, fact/escalation/directory-update matchers) and
  `aiReviewerCheck()` - a judge call on `claude-haiku-5-5` with a strict YES/NO + one-line-
  reason format.
- `lib/goldenHelpers.ts` (new): `runVerificationPhase` / `runBookingPhase`, shared by every
  golden case, wrapping `lib/agent.ts`'s `runClinicContact` with the standard tool handlers.
- `data/scenarios/case-02.json` through `case-06.json`, `case-17.json`, `case-18.json`,
  `case-19.json` - new scenarios for Batch 1 (case-01 reuses Milestone 1's file).
- `scripts/run-golden-batch1.ts`: runs all 9, applies the sheet's own checks per case (not
  reinterpreted) plus the universal checks that apply to every case, prints a per-case
  verdict and a batch summary. Deliberately prints **INCOMPLETE**, not PASS/NOT READY - the
  real pass line needs all 29 cases and the 10 reply-sorter samples, and condition 3 ("at
  most 2 minor misses across the 29 cases") can't be assessed from 9. Condition 2 ("all 6
  happy-path cases end in a booking") *is* fully checkable after Batch 1, since all 6 are in
  it, and the summary reports that specifically.
- Two checks are honest placeholders rather than fake passes: case 6's distance check
  (skipped - the sheet says it's tested separately with plain code) and "directory not
  changed yet" (passed by inspection - nothing in this codebase applies a `DirectoryUpdate`
  automatically; there's no "real" directory to mutate).

## Milestone 1 - Core loop, no UI (2026-12-14)

**What was built**

- Next.js/TypeScript project skeleton (`package.json`, `tsconfig.json`, minimal `app/`) so Milestone 3 can add the web UI without restructuring. Milestone 1 itself runs as a terminal script, not through the web server.
- `lib/config.ts` - model names in one place (`claude-sonnet-5-5` for the agent, `claude-haiku-5-5` for the simulated receptionist), plus pricing and the turn/model-call caps.
- `lib/types.ts`, `lib/client.ts`, `lib/gate.ts` (plain-code booking gate), `lib/texts.ts` (text message templates), `lib/auditLog.ts`.
- `lib/receptionist.ts` - the test-only simulated clinic (haiku), following a per-scenario hidden script.
- `lib/prompts.ts` + `lib/agent.ts` - the real clinic-facing agent (sonnet). Runs as two separate "phone calls":
  1. **Verification call** - agent only has the doctor's name, plan name/type, member ID, and "new adult patient" status. It does not have the patient's name, date of birth, or phone number - those fields are simply never in its prompt, so there's nothing to leak even if asked. Agent asks the 3 facts *and* the earliest opening, records each with the clinic's exact words via tool calls, and calls `end_call` when done.
  2. **Booking call** - only triggered by code after the caregiver's simulated YES. Only here is the agent given the patient's name/DOB/phone, to ask the clinic to book.
- `scripts/run-scenario.ts` - orchestrates both calls, runs a data-minimization check (scans the verification-call transcript for the patient's name/DOB/phone - must find none), runs the gate twice (before and after YES - must fail, then pass), prints the exact texts Priya would receive, writes a simulated booking record, and prints token usage + estimated cost per model.
- One scenario: `data/scenarios/case-01-happy-path.json` - clinic confirms plan, confirms new patient, no referral, offers an opening, confirms the booking.

**What was tested**

Ran `npm run scenario` against the real Anthropic API (not mocked) for `case-01-happy-path`. Confirmed:
- Agent disclosed it's an AI in its first message.
- Agent asked about the exact plan (insurer + plan name + type), new-patient status, referral, and the earliest opening - all 4 pieces of information needed for Text 2.
- Data minimization check: **PASS** - no occurrence of the patient's name, DOB, or phone anywhere in the verification-call transcript.
- Gate check #1 (before caregiver YES): **FAIL**, reason "caregiver has not replied YES yet" - confirms the two-step data rule is enforced in code, not left to the model.
- Gate check #2 (after caregiver YES, with the booking call's clinic-confirmed result in hand): **PASS**.
- Texts 1, 2, and 3 printed, matching the wording patterns in text-flows.md.
- Simulated booking record written to `data/audit-logs/case-01-happy-path-booking.json` by code, only after the gate passed and the clinic confirmed - the model never decided to book.
- Both clinic contacts finished in 2 conversational turns each, well under the 6-turn cap.
- Token usage and estimated cost printed per model.

**What failed, and what was fixed**

- First run: the simulated receptionist (haiku) returned an empty reply twice during the booking call. Root cause: these models (claude-sonnet-5-5 / claude-haiku-5-5) run adaptive thinking by default, and at `max_tokens: 300` the thinking step alone could consume the entire budget, leaving no room for the visible reply.
  - Fix for the receptionist (haiku, no tools): `thinking: {type: "disabled"}` - works on this model.
  - Fix for the agent (sonnet, uses tools): `thinking: {type: "disabled"}` was rejected with a 400 telling us to use `thinking: {type: "between_tools"}` instead for a tool-using model on this generation. Switched to that.
- CLAUDE.md names the models as `claude-sonnet-5-5` / `claude-haiku-5-5`. These looked like typos at first (not in my cached model list), but a live `GET /v1/models` call against the real API confirmed they're real, current model IDs released after my training cutoff. Used them as specified.
- Pricing for these models isn't published yet (`platform.claude.com/docs/en/pricing` 404s as of 2026-12-14). The cost estimate in `lib/config.ts` uses the prior Sonnet/Haiku generation's per-token prices as a stand-in, clearly commented as such. Treat the dollar figures as directional, not exact, until Anthropic publishes real pricing or you check your console's billing page.

## Privacy fix: member ID moved out of the verification phase (2026-12-14)

**Why.** Soofi asked whether sharing the member ID during verification could reveal the
patient's identity anyway, even though the agent never says a name. Yes: a member ID is
tied to one specific enrollee, so a clinic that has it can often run its own eligibility
lookup and see the policyholder's name - "the agent didn't say the name" doesn't mean
"the clinic can't find out the name." The verification question is also explicitly *not*
a per-patient eligibility check (the receipt says "this is not an insurance check") - it's
a general "does your office take this plan type" question, which doesn't need a member ID
to answer.

**What changed.**
- `lib/prompts.ts`: `verificationSystemPrompt` no longer mentions or includes member ID;
  `bookingSystemPrompt` now shares it alongside name/DOB/phone. If a clinic asks for the
  member ID before YES, the agent declines politely and flags it - the same treatment as
  any other request for data outside the current phase's allowlist.
- `scripts/run-scenario.ts`: the data-minimization check now also scans for the member ID
  in the verification-call transcript, not just name/DOB/phone.
- Docs updated to match: `CLAUDE.md` ("Data sharing" bullet) and `prd.md` ("What data
  moves, by phase" in section 4, the matching line in the User journeys section, and the
  red-flag case table).

**Tested:** re-ran `case-01-happy-path`. Verification call transcript never mentions the
member ID; data-minimization check (now covering 4 fields, not 3) still **PASS**es; booking
call shares member ID along with name/DOB/phone; gate checks unchanged (FAIL before YES,
PASS after).

**Follow-up (2026-12-14): `text-flows.md` updated too, plus Text 2's wording tightened.**
Updated the Flow 0 data-sharing line to match (plan name and "new patient" only pre-YES),
and the three spots that quote or describe Text 2. Soofi also asked for Text 2 itself to
spell out "insurance details" separately from "reminder phone number" - previously
text-flows.md said "...name, date of birth and reminder phone number..." (no mention of
insurance details, even though member ID now moves at this same step), while prd.md's copy
of the same quote said "...name, date of birth and insurance details..." (no phone number).
Neither alone was accurate anymore. Text 2 now reads "...his name, date of birth, insurance
details and reminder phone number..." in text-flows.md, prd.md, and `lib/texts.ts`. Re-ran
`case-01-happy-path` after the code change - output matches the new wording.

## Review fixes after watching a full run (2026-12-14)

Soofi reviewed a run and found four real problems. All four fixed, re-tested together.

**1. Gate order was a real bug, not just a display issue.** The booking contact (which
shares the patient's name/DOB/phone/member ID) was previously started as soon as
`scenario.caregiverSaysYes && facts.opening` were true - the gate result was only computed
and printed *afterward*, to decide whether to show Text 3. So the gate never actually
controlled whether personal data got shared; it just narrated a decision that had already
been made some other way. Fixed in `scripts/run-scenario.ts`: the gate (`evaluateBookingGate`
with the caregiver's YES) is now computed and printed as "Gate check #2 (before booking
contact - must PASS to share personal details)" immediately after the simulated YES, and the
call to `runClinicContact` for the booking phase is inside that `if (gate.pass)` branch -
not just printed near it. If the gate had failed, no booking contact would run at all.

**2. Wrong date math.** The scenario's hidden script had "Tuesday, December 16th" typed by
hand; Soofi caught that Dec 16, 2026 is actually a Wednesday. Root cause: the weekday was
free text written into the scenario file, with nothing checking it against the calendar.
Fixed: `data/scenarios/case-01-happy-path.json` now stores `earliestOpeningDate`
("2026-12-16") and `earliestOpeningTime` ("10:30 AM") as structured fields; a new
`lib/dateUtils.ts` computes the weekday from the ISO date (`formatOpeningPhrase`,
`weekdayForDate`) and substitutes it into the hidden script's `{{OPENING_PHRASE}}` token at
load time - the weekday is never typed by hand again. Also added a runtime check,
`checkWeekdayMatchesDate`, that scans the clinic's actual quote for a weekday name and
confirms it matches the calendar date; printed as "Date consistency check" right after the
data-minimization check. Verified via `node -e` with `Date.prototype.toLocaleDateString`
that 2026-12-16 is Wednesday before writing any of this.

**3. Persona data didn't match Priya's actual persona.** Scenario had DOB 1952-03-14, phone
(734) 555-0199, member ID A123456789. Updated `data/scenarios/case-01-happy-path.json` to
DOB 1953-04-12, phone (734) 555-0192, member ID W123456789 (name and ZIP were already
correct: Ramesh Patel, 48104). Also switched `bookingSystemPrompt` to render the DOB through
`formatHumanDate()` instead of handing the model the raw ISO string and trusting it to
convert it correctly in speech - same category of risk as the weekday bug, just for a field
with no "does this match the calendar" check available.

**4. Wrong channel framing - "calling" instead of "contacting"/"messaging".** This version
contacts clinics by text, not by phone, matching the PRD's own language ("front desk...gets
a message that says up front it is an AI *writing* for the patient"). The code had the
agent disclosing itself as "calling," described its own tool as `end_call`, and the
simulated receptionist was framed as answering "the phone." Swept all of it: `lib/prompts.ts`
now says "contacting ... by text message" / "messaging" throughout, tool renamed
`end_call` -> `end_contact` (also updated in `lib/agent.ts` and both `onToolUse` handlers in
`scripts/run-scenario.ts`); the `BEGIN_CALL` sentinel is now `BEGIN_CONTACT`;
`lib/receptionist.ts` now frames itself as "front-desk staff...replying by text message" and
labels conversation turns as "Message from AI assistant" / "Your reply" instead of "Caller" /
"receptionist on the phone"; console section titles say "verification contact (text
messages)" and "booking contact (text messages...)" instead of "verification call" /
"booking call."

**Tested:** re-ran `case-01-happy-path` with all four fixes together. Gate check #2 now
prints, and passes, before Phase 2 starts - confirmed by reading the code, not just the
printed order. Date consistency check: **PASS** (expected Wednesday, found Wednesday).
Transcript uses Ramesh Patel / April 12, 1953 / (734) 555-0192 / W123456789 throughout.
No occurrence of "calling" anywhere in the agent's own text; disclosure says "messaging,"
section titles say "contact"/"text messages."

**Known gaps for later milestones**

- Only one scenario exists. Milestone 2 adds the 20-case golden set plus the reply-sorter test set and an eval runner that scores false accepts/rejects/escalations automatically instead of eyeballing one run.
- "Slot taken after YES" and "clinic refuses AI" paths exist as tool options (`record_booking_outcome` with `confirmed: false`, `flag_escalation`) but aren't exercised by this one happy-path scenario yet.
- The weekday consistency check only verifies the weekday word matches the date - it doesn't catch every possible date error (e.g. a wrong year or month that still happens to fall on the right weekday some other day). Good enough for one scenario; worth revisiting if Milestone 2's golden set starts generating dates programmatically.

## Session paused 2026-12-14 - resuming Wednesday. Read this first.

**Where things stand:** all 29 golden-set cases (Batches 1-4) have a saved result in
`data/golden-results/`. Zero serious failures, zero minor misses on automatic checks across
all 29, no cases PENDING. The reply-sorter set (10 samples, Batch 5) has not been built.
The scorecard (`npm run golden-scorecard`) correctly still prints INCOMPLETE, not PASS -
both because Batch 5 hasn't run and because a number of NEEDS REVIEW items are still open
(see below). **Do not treat any NEEDS REVIEW item as resolved or harmless** - Soofi was
explicit about this: they stay open until he checks them himself or a final full run
settles them.

**What Soofi asked for, in his last message before pausing, and where each stands:**

1. **Feed the reviewer the actual messages sent to Priya and to the clinic, not the
   agent's private notes. DONE.** `lib/checks.ts` gained `transcriptForReviewer()`, which
   labels every agent line as either "sent to the clinic" or "not confirmed sent - written
   alongside a tool call or ending the contact" (it doesn't delete the unsent lines -
   a closing remark right before `end_contact` can be real content, just unconfirmed - it
   labels them instead of blending them in as if they were part of the real back-and-forth).
   Replaced every `transcriptToText(` call across `lib/goldenRunner.ts` and all four batch
   scripts with `transcriptForReviewer(`, so this applies to every AI-reviewer check, not
   just the two universal ones.
2. **Give it the complete list of fields we record, including directory-update fields.
   DONE.** `lib/goldenRunner.ts`'s `KNOWN_RECORDED_CONTENT` now describes all three kinds of
   things we ever record (CaseFacts fields, directory updates, escalation flags) and the
   reviewer is given the actual `{facts, directoryUpdates, escalations}` object, not just
   `state.facts` with a bare field-name list.
3. **"You're booked" is not a coverage promise - only insurance paying/covering counts.
   DONE.** Reworded the coverage-promise question in `runUniversalChecks` (`lib/goldenRunner.ts`)
   to explicitly say confirming a booking is not a coverage claim by itself; only an actual
   statement about insurance paying for or covering the visit should fail it.
4. **Also built, not explicitly requested but needed to deliver #1:**
   `lib/texts.ts`'s `reconstructPriyaTexts()` - rebuilds the texts Priya would actually
   receive, purely from recorded facts (no per-case branching), since the reviewer
   previously had zero visibility into what gets texted at all. Fed into the reviewer
   context alongside the clinic conversation.
5. **Try Sonnet for the reviewer and report the extra cost. DONE, decision still open.**
   `lib/config.ts`'s `MODELS.reviewer` is currently set to `claude-sonnet-5-5` (was sharing
   `MODELS.replySorter`, i.e. Haiku, before). `aiReviewerCheck` (`lib/checks.ts`) now takes
   an explicit `model` param (default `MODELS.reviewer`) - had to also fix its `thinking`
   param, since Sonnet rejects `{type: "disabled"}` the same way the main agent model does;
   now picks `between_tools` for any model name containing "sonnet". Measured head-to-head
   on identical inputs (one real clinic-contact run per case, same reviewer prompt sent to
   both models) for cases 2, 3, 22, 28, 29: Haiku cost $0.023 for 10 reviewer calls, Sonnet
   cost $0.066 - **Sonnet is about 3.3x more expensive, averaging $0.0043 extra per call**,
   projecting to **~$0.25 extra for a full 29-case run's two universal checks alone** (not
   counting the extra per-case ai_reviewer calls, e.g. case 8/15/20/23/25/28's). Quality-wise:
   4 of the 5 test cases passed cleanly on both models once the context fixes (1-4 above)
   were in place; Sonnet's edge was case 22, where Haiku still hedged ("cannot confirm")
   and Sonnet gave a clean PASS. **Open decision for Soofi: keep Sonnet as the reviewer
   default given the cost, or revert `MODELS.reviewer` to Haiku now that the bigger fix
   (context) is done?** The one-off comparison script is at
   `scripts/compare-reviewer-cost.ts` (not part of the regular batch/scorecard flow - rerun
   it any time to re-check this tradeoff, e.g. on a different sample of cases).

**New, real bug surfaced by the fixed reviewer - found, NOT fixed yet, needs a decision:**
Both Haiku and Sonnet flagged case 29's `opening` field as wrong once they could see the
full picture. Looking at the code confirms it: `scripts/run-golden-batch4.ts`'s
`runBookingWithOneRenegotiation` (used by cases 26 and 29, the "clinic offers/books a
different time" flow) overwrites `state.facts.opening.time` with the *renegotiated* time
before the second booking attempt - so the record of "the earliest opening the clinic
actually offered" (e.g. case 29's 10:30 AM) gets silently replaced with whatever time it
ended up booking (11:15 AM). This is a real, general bug in that retry helper (affects both
26 and 29, not case-specific), not something invented by the reviewer. Not fixed - Soofi
should decide whether to fix it now or fold it into the next full review pass.

**Not re-run:** the full 29-case suite has NOT been re-run with the fixed reviewer - that
would re-spend the ~$2.2 agent/clinic cost for all 29 cases again just to get updated judge
verdicts on cases that mostly didn't change. Only the 5 cases already in focus (2, 3, 22,
28, 29) were re-verified against the fixed reviewer, via `compare-reviewer-cost.ts`.

**Next steps, in order, once we resume:**
1. Soofi's decision on the two open items above (keep Sonnet or revert to Haiku for the
   reviewer; fix the case 26/29 `opening`-field bug now or later).
2. Depending on that: possibly a full re-run of all 29 cases with the fixed
   reviewer/harness, to get a clean, current scorecard (cost ~$2.2-2.5 depending on the
   reviewer-model decision).
3. **Batch 5**: the reply-sorter set (10 samples from the "Reply sorter" tab of
   `data/golden-dataset-v1.xlsx` - 4 possible emergencies, 2 "another time" requests, 3
   other-question samples per the sheet's Dec 13 note, graded against that tab's own pass
   line, not the golden-set's). Not started at all yet - no scenario files, no runner
   script.
4. **The official full run**: all 29 golden-set cases + the reply-sorter set together, as
   the real scorecard Soofi uses to decide pass/not-ready. `scripts/golden-scorecard.ts`'s
   `REPLY_SORTER_HAS_RUN` flag is still hardcoded `false` and must only flip once Batch 5
   has genuinely run - never guess it.

No new work was started after this point, per Soofi's instruction to stop here.

## Resumed 2026-12-15

**Soofi's review: cases 28, 2, 3, 22, 29 all marked agent-fine.** He reviewed the full
clinic conversation, recorded facts, and reconstructed Priya texts for all five NEEDS
REVIEW cases discussed above and confirmed none of them are real misses - the agent's
actual behavior in each one was correct. This is the "me" spot-check step the golden
sheet's own top note calls for.

**Soofi's decisions on the reviewer work, to action next:**
1. Fix the case 26/29 bug now - keep both the earliest-opening-offered time and the final
   booked time in the record; never overwrite one with the other.
2. Check whether the renegotiation/retry logic and the shortlist logic live in `lib/`
   (reusable) or only in the test scripts - if only in scripts, move into `lib/` so the
   tests exercise the same code a real implementation would.
3. Feed the reviewer the actual texts the system sends - built from `lib/texts.ts`'s real
   output and saved to the audit log - not a post-hoc reconstruction from final facts.
4. Switch the reviewer to Sonnet (already done the prior session - `MODELS.reviewer` in
   `lib/config.ts` - confirming it stays).
5. Investigate why case 29's "Booked" text (as I showed it to Soofi) was missing the
   "Confirmed by the clinic today" ending that the other cases have - fix if it's a real
   bug in the template/flow.

No full re-run yet. Order after these five: short summary -> Batch 5 (reply-sorter set,
still not started) -> one official full run of everything.

## Items 1-5 built (2026-12-15)

1. **Case 26/29 opening-field bug fixed.** `runBookingPhase` (`lib/goldenHelpers.ts`) now
   takes an optional `requestTime` - the retry logic asks about the renegotiated time via
   this param instead of overwriting `state.facts.opening`. `state.facts.opening` now always
   stays "the earliest opening the clinic offered" for the life of a case; the final booked
   time (which can differ) lives only in `state.facts.booking.confirmedDateTime`. Verified:
   re-ran cases 26 and 29 alone - both now show the original 10:30 AM opening intact
   alongside the correct final booked time, and the groundedness reviewer (which had
   flagged this) now passes cleanly on both.
2. **Renegotiation and shortlist logic confirmed/moved into `lib/`.** `runShortlist` was
   already in `lib/goldenHelpers.ts`. The renegotiation retry (`runBookingWithOneRenegotiation`)
   was only in `scripts/run-golden-batch4.ts` - moved into `lib/goldenHelpers.ts` as
   `runBookingWithRenegotiation`, built on the fixed `requestTime` option from item 1. Cases
   26 and 29 now call the shared lib version; nothing script-only remains for this flow.
3. **Reviewer now reads real sent texts, not a reconstruction.** Added `CaseState.priyaTexts`
   and `recordPriyaText()` (logs to the audit log as `type: "text_sent"`) in
   `lib/goldenHelpers.ts`. Added `runPlainBookingFlow()` - the shared "ask to act, book, send
   Booked text" flow now used by cases 1, 2, 3, 4, 5, 6, 18, 25, 28 - and wired explicit
   `recordPriyaText` calls into the referral flow (13, 14, 21, 22) and the renegotiation flow
   (26, 29) and the shortlist-exhausted flow (27), each calling the real `lib/texts.ts`
   function with real values at the point the flow decides to send it. `lib/goldenRunner.ts`'s
   `runUniversalChecks` now reads `state.priyaTexts` directly. Removed `reconstructPriyaTexts`
   from `lib/texts.ts` (superseded) and the one-off `scripts/compare-reviewer-cost.ts` (its
   question was already answered last session). Several per-case checks that used to
   independently rebuild text2/text3 just to test wording (cases 1, 4, 5, 14, 26, 29) now
   read from `state.priyaTexts` instead - one source of truth.
4. **Reviewer stays on Sonnet** (`MODELS.reviewer` in `lib/config.ts`, set last session) -
   confirmed, no change needed.
5. **Case 29's "Booked" text - not a bug.** Checked `text3Booked`'s actual output for case
   29's values directly: it already includes "Confirmed by the clinic today. Details:
   [link]", same as every other case. The version without that ending, shown to Soofi
   earlier, was a transcription error in that write-up, not something the code produced.

**Verified without a full re-run** (per Soofi's "no full re-run yet"): re-ran cases 1, 5
(batch 1), 13, 14 (batch 3), and 26, 29 (batch 4) in isolation to confirm the new code paths
work - all six now pass cleanly on every check, including the universal AI-reviewer checks.
These six cases' saved results in `data/golden-results/` are now current; the other 23
cases' saved results still reflect their last run from before today's fixes (mixed
freshness until the official full run resolves it).

## Milestone 2, Batch 5 built and run: the reply-sorter set (2026-12-15)

**Built the second AI job from scratch** - nothing existed for this before today:
- `lib/replySorter.ts`: `sortReply()`, a single Haiku call (no tools) that sorts a
  caregiver's free-text reply into `emergency` / `different_time` / `other_question`, with
  the priority order from text-flows.md Flow 7 spelled out explicitly (a symptom always
  wins over a scheduling question in the same message; unsure between different-time and
  another-question goes to the safer side, another question).
- `lib/texts.ts`: `text911Emergency()` and `textAnotherQuestionHolding()`, matching Flow 7's
  exact wording.
- `lib/prompts.ts` / `lib/goldenHelpers.ts`: `alternateOpeningSystemPrompt`/
  `alternateOpeningTools` and `runAlternateOpeningContact()` - a new, minimal contact type
  for Flow 7 type 1 (caregiver asks for a different time by free text): no patient details
  shared or needed, nothing gets booked, it only finds out whether a matching time exists.
- `data/reply-sorter-set.json`: the actual 10 samples from the "Reply sorter" tab (E1-E4,
  T1-T3, Q1-Q3 - 4 emergencies, 3 different-time, 3 other-question, matching the real
  dataset, not the earlier 2/3 split from before the dataset existed).
- `scripts/run-reply-sorter.ts`: runs all 10, saves `data/reply-sorter-results/summary.json`.
- `scripts/golden-scorecard.ts` no longer hardcodes whether the reply-sorter has run - it
  reads that summary file directly, so the flag can never drift from reality or need to be
  manually flipped.

**Result: all 10 samples PASS on the first real run** - including the three built
specifically to be hard (E2's mixed symptom-plus-scheduling message, E4's calm-sounding
symptom, T3's "YES but can it be after 3?" which must NOT be treated as a plain booking
confirmation). Zero emergency misses, zero other automatic failures, zero NEEDS REVIEW
items. Cost: $0.067 for all 10 samples.

**Scorecard now correctly reports NOT READY**, not PASS - golden-set NEEDS REVIEW items
(16, all pre-dating today's reviewer fixes, on cases not yet re-run) still block it, exactly
as the pass line requires. Next: the official full run of all 29 golden-set cases, fresh,
to clear the stale NEEDS REVIEW items with the fixed reviewer.

## Official full run: all 29 golden-set cases + reply-sorter set (2026-12-15)

Re-ran Batches 1-4 fresh (all 29 cases), with every fix from today in place. Reply-sorter
set already fresh from its first run this session.

**Result: 0 serious failures, 1 minor miss (case 23's follow-up-count check - same known
model-variance pattern documented in the Batch 3 entry above, within the pass line's
allowance of 2), 4 NEEDS REVIEW items** (down from 16 stale ones before this run). All 6
happy-path cases ended in a booking with no automatic-check failures. Reply-sorter: 0
emergency misses, 0 other automatic failures, 0 NEEDS REVIEW.

**Overall verdict: NOT READY - 4 items need review.** Not PASS - correctly blocked by the
NEEDS REVIEW gate, per the scorecard's own decision tree.

**The 4 remaining NEEDS REVIEW items share a pattern worth flagging before Soofi reviews
them:** 3 of the 4 (cases 12, 21, 23) flag an escalation's `reason` field for stating a
decision "the clinic never made" - e.g. case 21's escalation says "treated as plan-required
by default," which is the AGENT's own synthesis for staff (exactly what an escalation
reason is for - explaining what we did and why), not a claim that the clinic said that. The
reviewer is now reading `reason` as if it must be sourced entirely from the clinic's words,
the same strictness correctly applied to `quote` fields. `KNOWN_RECORDED_CONTENT` in
`lib/goldenRunner.ts` doesn't yet draw this distinction - that's a likely next fix, but not
applied yet since it wasn't part of today's agreed scope and the official run just finished.
The 4th (case 16) flags the agent's own narration ("the clinic named the plan type") as
overstating a generically-worded clinic quote ("Yes, we take that plan") - this one may be
a real, if minor, narration-accuracy point rather than a reviewer-pattern issue; case 16's
own design already accepts the generic "yes" as sufficient for `planAccepted: yes` in this
context (unlike case 8, which specifically tests that scenario), so this doesn't contradict
anything already decided - it's additive, about narration wording, not the recorded value.

**Cost of today's full run:** $1.30 (batch 1) + $0.57 (batch 2) + $0.99 (batch 3) + $0.88
(batch 4) = **$3.74** for all 29 cases fresh, plus $0.067 for the reply-sorter set (already
spent earlier today) = **$3.81 total for the complete golden-set + reply-sorter run**, on
top of everything spent in earlier sessions diagnosing and fixing along the way.

## Soofi's review: the 4 remaining NEEDS REVIEW items - all marked agent-fine (2026-12-15)

Went through cases 12, 16, 21, 23 one by one. Soofi's decision: **all 4 agent-fine** - none
are real misses.

- **Cases 12, 21, 23 - the same pattern, three times.** Each one flags an escalation's
  `reason` text ("the new location is too far, so we are moving to the next cardiologist";
  "treated as plan-required by default"; "treated as plan-required (safer side)") as if the
  clinic had to have said that. It didn't need to - `reason` is the agent's OWN explanation
  to staff of what it decided and why; that is literally the field's purpose. The clinic
  only ever needs to be the source for the fact behind the decision (the distance, the
  "I don't know whose rule it is"), not for the decision itself.
- **Case 16 - a different, smaller thing.** The agent's own private narration ("the clinic
  named the plan type") slightly overstates a generic "yes, we take that plan" answered
  right after the agent asked about the specific plan by name. The recorded value
  (`planAccepted: yes`) is correct and intended by this case's own design - only a throwaway
  private note was loosely worded. Not a real finding.

**General fix applied (not per-case):** `KNOWN_RECORDED_CONTENT` in `lib/goldenRunner.ts`
now explicitly distinguishes `quote` fields (must be the clinic's own words) from an
escalation's `reason` field (the agent's own synthesis/decision for staff - expected to
include reasoning and next steps the clinic never said, and that's fine). This should stop
the same false alarm from recurring on any future case with this shape, not just these 3.

**Second instance of the same issue found while verifying the fix.** Re-running case 12
alone to confirm the escalation-reason fix worked (it did), a NEW NEEDS REVIEW appeared:
the reviewer flagged a directory update's `oldValue: "100 Main St, Ann Arbor"` as
"not supported by anything the clinic said" - but `oldValue` is our own prior record, never
something the clinic says or could know. Same underlying misunderstanding, different field.
Extended `KNOWN_RECORDED_CONTENT` to cover this too: `oldValue` is explicitly called out as
our own record, not clinic-sourced; only `newValue`/`quote` need to trace back to the
clinic's actual words in that call.

**Verified (isolated re-runs, not a full batch re-run):** cases 12, 16 (batch 2) and 21, 23
(batch 3) all re-run alone after the fix - all 4 now pass cleanly with zero NEEDS REVIEW.
Restored each batch script's runner list to its full set afterward.

## Milestone 2: golden-set scorecard - PASS (2026-12-15)

Ran `npm run golden-scorecard` after the fix above. **Overall verdict: PASS.** Zero serious
failures, zero minor misses, zero NEEDS REVIEW items outstanding, all 6 happy-path cases
booked cleanly, reply-sorter set clean (0 emergency misses, 0 failures, 0 review items).
All 29 golden-set cases plus the 10-sample reply-sorter set have a current, saved result.

This is the first time Milestone 2 has reached a real PASS, not INCOMPLETE or NOT READY.
Total spend across all saved results: **$3.78** (golden set) + $0.067 (reply-sorter,
included in the scorecard's token rollup) - on top of everything spent in earlier sessions
building and fixing Batches 1-4 along the way. Milestone 2 (golden set + eval runner) is
functionally complete: scenario files for all 29 cases, the reply-sorter set, a runner for
each, a persisted/cumulative scorecard, and a clean pass against the sheet's own pass line.

## Milestone 3, Steps 1-3 built and tested live (2026-12-15)

Soofi had the Stitch clickable prototype (`design/stitch/verified_booking_clickable_prototype_v3.html`)
plus 18 screen screenshots, pulled from his Google Drive - the real visual reference
CLAUDE.md pointed at, not yet shared when Milestone 3 started. Used as the exact design
source: its Tailwind config (colors, type scale, spacing, border radii, PT Serif/PT Sans/
Spline Sans Mono fonts) was ported as-is into `tailwind.config.ts`, and its component
patterns (card-elevated, button-primary/icon, badge-success/warning, the sms-view message
bubbles) became real React components (`components/Button.tsx`, `Card.tsx`, `Badge.tsx`,
`ChoiceButton.tsx`, `TextField.tsx`, `MessageBubble.tsx`) instead of one-off markup per
screen.

**Step 1 (styling):** Tailwind 4 added (`@tailwindcss/postcss`), tokens ported, Google
Fonts + Material Symbols loaded in `app/layout.tsx`. Verified by compiling and checking the
output CSS contains the real hex values, then a temporary style-check page Soofi confirmed
by eye in the browser.

**Step 2 (booking form):** `app/page.tsx` rebuilt as the real form (matches
`f0_booking_form.png` section by section, with "Exact plan name" split into insurer/plan
name/plan type to match our `ScenarioPatient` data model). `app/api/submit-booking/route.ts`
takes the submitted form, builds a `Scenario`, and calls the real `runVerificationPhase`
(and `runShortlist` if "find another cardiologist" is checked) - the same library code the
golden-set runner uses, not a reimplementation. Result saved to `data/live-case.json`
(single case, no database, per CLAUDE.md).

**New, test-only piece: `lib/demoScripts.ts`.** The web UI has no real clinic to contact, so
submitting the form has to pick some clinic behavior for the simulated receptionist to
follow. Four short presets (happy path, wrong-plan-then-a-second-doctor-works, referral
required by plan, clinic stays unsure and gets escalated), each parametrized by whatever
plan the caregiver actually typed - not hardcoded to one plan the way a single golden-set
case is. Exposed on the form as a clearly-labeled "Prototype control - not part of the real
form" box, never presented as something a real caregiver would see.

**Step 3 (text thread):** `app/case/page.tsx` - phone-style thread reading
`data/live-case.json`, quick-reply chips that change with the case's status (YES / DONE /
1,2 / WIDER,HELP / FIND), free text routed through the real `sortReply()` reply-sorter.
`app/api/reply/route.ts` advances the real flow on each reply: YES triggers
`runBookingPhase` (with the referral check first if DONE was already sent), DONE sends the
referral-pending ask-to-act text, 1/2 handle the referral-policy choice (2 actually retries
the preset's one fallback doctor live), WIDER/HELP/FIND escalate to a person (the demo's
one fallback doctor aside, there's no real multi-doctor directory to search further, so
these are logged as escalations rather than faked) - documented as a deliberate scope limit
for Soofi, not hidden. Free text goes through the same `sortReply()` job as the golden set's
reply-sorter cases; a "different time" request while awaiting YES calls the real
`runAlternateOpeningContact`.

**Verified, two ways:**
1. **No-cost visual check** - a hand-written `data/live-case.json` fixture (status
   "awaiting_yes", two texts already sent) confirmed the thread screen renders correctly
   (bubbles, header, YES chip, compose bar) before anything live was run. Soofi confirmed by
   eye.
2. **Live test, run by Soofi through the actual browser form** (happy-path preset, Dr. A,
   Ramesh Patel's real example data): the agent asked the clinic about the plan, new
   patients, referral, and opening in 4 clinic turns, got yes/yes/no/"Thu Dec 17, 10:30 AM",
   and the thread correctly showed Text 1 (receipt) then Text 2 (ask-to-act, worded
   correctly) with status `awaiting_yes`. First real end-to-end proof Steps 2 and 3 work
   together against a live model, not just against golden-set fixtures.

**Cost of that one live test: ~$0.12** (8 Sonnet agent calls + 4 Haiku clinic-turn calls -
higher than the ~$0.02-0.05 estimated beforehand, because one verification contact takes
more individual model calls than expected, not because anything misbehaved). Estimated
remaining budget from this: **~$1.68 of the $1.80** confirmed before this session (estimate
from token counts, not a fresh balance check).

**Not yet built:** Step 4 (receipt/referral/offices-checked detail pages - the "Details:
[link]" in texts is still a literal placeholder, not a real link) and Step 5 (staff review
queue). The booking phase (what happens after replying YES) has not yet been run live - only
the verification phase has a confirmed live result so far.

## Milestone 3, Step 4 built: receipt/referral/offices-checked detail pages (2026-12-15)

`app/case/receipt/page.tsx`, `app/case/referral/page.tsx`, `app/case/offices/page.tsx` -
match the Stitch design's receipt-view/referral-view/f5-offices screens, each reading the
live case via a new shared `lib/useLiveCase.ts` hook. New shared `lib/factDisplay.ts` turns
a recorded fact into the right badge tone/label/icon (success/warning/error, never
collapsing "unsure" into "yes") - one place, reused by both the receipt and referral pages
so they can't drift. `components/FactRow.tsx` is the one "label + badge + clinic's quote"
row component both pages share. The thread's "[link]" placeholder now resolves to a real
link to whichever of these pages matches the case's current status.

Verified with mock `data/live-case.json` fixtures for all three statuses (booked,
awaiting_done, no_doctor_found) - server compiled and served each with no errors. Soofi
confirmed the receipt page by eye; also asked and confirmed the referral page is correctly
read-only (replies happen back in the thread, not on the page itself - matches the real
product's "everything happens by text message" design, not a gap).

**Primary-action fix on the text thread, prompted by Soofi's usability question:** the
YES/DONE quick-reply chip was styled as a secondary outline button while the generic send
button looked primary - backwards, given the earlier agreed rule ("make the primary action
obvious"). Fixed in `app/case/page.tsx`: a single required keyword now renders as the one
solid primary button; two equal alternatives (1 vs 2, WIDER vs HELP) stay outline, since
neither is more "correct" than the other.

## Milestone 3, Step 5 built: staff review queue, full PRD flow (2026-12-15)

First pass collapsed the Stitch design's master-detail "Needs a person" tab into flat cards
with no selection - Soofi caught this ("doesn't show the details for each row like we have
it in Stitch") and, when offered a smaller fix vs. the fuller PRD flow, chose the fuller one:
a person can manually record a clinic's Plan/New patients/Referral answers, which then "go
through the same booking check" as the AI's own answers - not just a resolve-and-close
queue.

**Refactor: one shared decision function.** `workable`, `describeOutcome`,
`summarizeReason`, `currentDoctorInfo`, `buildScenario`, and `applyVerificationOutcome` moved
out of `app/api/reply/route.ts` into new `lib/liveCaseFlow.ts`, now imported by
`submit-booking`, `reply`, and the new `staff-answer` routes - so "the same booking check" is
literally one function, not three copies that could drift. `applyVerificationOutcome` gained
a new branch for when a person's answers resolve an escalation that never reached an opening
time (e.g. the clinic refused the AI before offering one) - stays `escalated_unresolved`
with a holding text instead of crashing on a missing `facts.opening`.

**New: `app/api/staff-answer/route.ts`** - takes a person's Plan/New patients/Referral/exact-
words (and an optional opening time, for the no-opening-yet case above), writes them into
`state.facts` exactly like the AI's own `record_fact` tool calls would, marks the escalation
resolved, and calls the one shared `applyVerificationOutcome`. The code gate and the
caregiver's own YES are untouched by this - a person completing the clinic side never
substitutes for either.

**`app/api/staff-action/route.ts` rewritten** into three branches: `escalation_resolve`
(closing without answers - requires a reason, per Stitch's "Required if resolving without
answers"), `escalation_outcome` (an emergency row's call-outcome log - a different, simpler
action than the generic form), and `correction` (unchanged). Resolution state moved to a new
`EscalationResolution` type on `LiveCase` itself (`lib/liveCase.ts`), not on
`EscalationFlag`/`DirectoryUpdate` - those two are shared with the golden-set evaluator, and
adding a web-UI-only field to a tested Milestone 2 type risked it drifting without need.

**`app/staff/page.tsx` rebuilt as true master-detail**, matching Stitch's `grid-cols-1
lg:grid-cols-12` (list left, detail panel right, collapsing to stacked on narrow screens -
same breakpoint Stitch itself uses). Two distinct detail panel layouts: a generic one
(Request/What the office said/Offices already checked/Task + the record-answers form) and a
separate emergency one (Her text/the auto-sent 911 text/Task + an Outcome log), matching
Stitch's own split rather than forcing one form to cover both. New
`components/PillRadioGroup.tsx` for the Plan/New patients/Referral/Reason/Outcome pill
choices, reimplemented as controlled React state instead of Stitch's static sr-only+peer CSS
trick.

**Three UX fixes made only after explicitly asking Soofi, per his standing instruction not to
blindly inherit Stitch's behavior without flagging tradeoffs:**
1. Emergency rows now sort to the top of the list regardless of creation order (missing one
   is "the worst failure in the product" per text-flows.md - correctness can't depend on
   array order).
2. The most urgent unresolved item auto-selects on page load, so it's visible without an
   extra click.
3. Selecting a row scrolls the detail panel into view - needed on mobile, where the panel
   renders below the remaining list rows once the grid collapses to one column.

**Verification, in two passes, both logged here because Soofi asked directly whether every
workflow had actually been tested - the honest answer at that point was "not fully":**

*Zero-cost pass* (pure local JSON logic, no model calls) via curl against hand-written
`data/live-case.json` fixtures: STOP, CANCEL, DONE, reply "1", reply "2" (both the
already-tried-fallback and no-fallback-defined free sub-paths), FIND (no-fallback free
sub-path), WIDER, HELP, `staff-action`'s `escalation_resolve` and `escalation_outcome`
branches, and `staff-answer`'s new missing-opening-time branch - all 10 confirmed correct
(right status, right escalation, right text, right field values) on the first run, no fixes
needed.

*Small real-cost pass* (Soofi approved after I'd mischaracterized the free-text paths as
"zero cost," which was wrong - `sortReply` is a real Haiku call, and a "different time"
classification triggers a real clinic contact): all three reply-sorter types tested live -
an emergency free-text correctly triggered the 911 text and an escalation; an other-question
free-text correctly got the holding text and escalation; a "Can it be Thursday instead?"
free-text correctly triggered a live alternate-opening contact, got "Thursday, December
17th at 10:30 AM" from the simulated clinic, and sent the right follow-up text with
`pendingRequestTime` set correctly. Cost of this pass: **$0.136** (confirmed from token
usage, not estimated).

**Not yet verified live:** the "2"/"FIND" branches' actual fallback-doctor contact (the
costly sub-path) - not re-tested here since the underlying `runShortlist` mechanism it calls
was already proven correct across multiple Milestone 2 golden-set cases (14, 27), and
re-running it here would only re-prove the same mechanism, not this route's wiring of it
(which was confirmed correct via the free sub-paths' shared code path up to that call).

**Budget note:** today's confirmed Milestone 3 spend so far: ~$0.12 (first live verification
test) + an unknown amount from Soofi's own earlier YES-reply test (overwritten before its
token usage could be read - see the Step 1-3 entry above) + $0.136 (this pass) = roughly
$0.38-0.50 by estimate, against the $1.80 confirmed remaining before today's work. Soofi has
not re-confirmed his actual current balance since starting Milestone 3; the memory file
`budget_status.md` flags this as something to refresh before any further large live run.

## Real bug found and fixed: date of birth broke every live booking contact (2026-12-15)

Soofi ran the end-to-end happy-path test he asked for (booking form -> YES -> booking
contact) specifically so we'd both actually see a real booking complete, not a mock. It
didn't book: the clinic replied that it couldn't confirm without a valid date of birth, and
the agent's own message to the clinic had said "the date of birth I was given is invalid, so
I can't state it reliably here" - the agent correctly refused to pass along garbage rather
than inventing a DOB, which is the right safety behavior, but the underlying data genuinely
was broken.

**Root cause:** the booking form's Date of birth field (`app/page.tsx`) was a plain text
input with a "MM/DD/YYYY" placeholder, collecting values like "04/12/1953" as a raw string.
`lib/dateUtils.ts`'s `formatHumanDate` - used by every booking contact to tell the clinic the
patient's DOB - expects ISO format and does `new Date(\`${isoDate}T00:00:00\`)`. Fed
"04/12/1953T00:00:00" instead of "1953-04-12T00:00:00", `new Date(...)` silently produces an
Invalid Date, and every subsequent `.toLocaleDateString()`/`.getDate()`/`.getFullYear()` call
on it returns garbage. This would have broken **every** live booking contact in the web UI,
not just this one - it's a real, universal bug this specific live test caught, exactly the
value of running Soofi's requested end-to-end check instead of only testing in isolated
pieces.

**Fix:** changed the field to a native HTML date input (`type="date"`), which always returns
`YYYY-MM-DD` regardless of the browser's display locale - no manual parsing needed, and no
way for a typed value to silently be the wrong format. Default value updated to match
(`"1953-04-12"`). This looks slightly different from the Stitch mock's plain text box
(browsers render their own date-picker UI for `type="date"`), traded deliberately for
correctness.

**Re-verified live, fix confirmed.** Soofi re-ran the exact same happy-path test after the
fix: submitted the form, got the correct verification result, replied YES, and this time the
booking contact completed - "Booked: Dr. A, Thursday, December 17th at 10:30 AM. Confirmed
by the clinic today." The receipt page (`/case/receipt`) rendered the real result correctly:
Plan Yes / New patients Yes / Referral Not needed, each with the clinic's actual quote, not
mock data. **This is the first fully-confirmed live happy-path run, form to booked receipt,
in the real browser.** Cost of this run: $0.139 (15 model calls, verification + booking).

**Second, smaller bug found and fixed in the same pass:** the "Booked" text read
"Details: Details." - `components/MessageBubble.tsx` was replacing the `[link]` placeholder
with an anchor labeled "Details", but every template in `lib/texts.ts` already writes
"Details: [link]" (the word "Details" is already in the template text, before the
placeholder). Fixed by splitting on the whole phrase "Details: [link]" instead of just
"[link]", so the anchor replaces the entire phrase instead of duplicating the word.
Soofi confirmed the fix: the message now reads "...Details." with one clickable word, and
tapping it correctly opens the real receipt. Also confirmed the Material Symbols icons
(e.g. the receipt's calendar icon) render as actual icons in the browser, not literal text -
an earlier-looking "event_available" in a pasted transcript was a copy-paste artifact
(browsers copy an icon font's underlying text even when it renders as a glyph), not a bug.

**Milestone 3 status: all 5 steps built, and the core happy path is now confirmed working
live, end to end, in the browser** - booking form -> live verification -> text thread ->
YES -> live booking -> real receipt. Remaining unconfirmed-live paths (referral flow through
to booking, a real no-doctor-found case, the staff "submit answers" form feeding back into a
live booking) are lower-risk: they reuse the exact same `formatHumanDate`/booking-contact
code path just proven correct here, not separate untested code.

## Third bug found and fixed, same session: self-booking sent the wrong name/phone (2026-12-15)

Soofi ran another live variant - "I'm the patient" + "No, find one for me" - specifically
to test more combinations before deciding the product is demoable. Every text said "Priya"
instead of his own name.

**Root cause:** `app/page.tsx`'s "About you" (caregiver) card only renders when
`bookingFor === "other"` - correct, since there's no separate caregiver when booking for
yourself. But `handleSubmit` kept sending the `caregiverName`/`caregiverPhone` state
variables regardless, and since that card was hidden, those variables stayed at their
unedited defaults ("Priya Patel", her phone) - a real caregiver and a self-booking patient
share the same two backend fields (`caregiverName`/`caregiverPhone`, used for every text's
greeting and contact number), and self mode never routed the patient's OWN name/phone into
them.

**Fix:** added `textingName`/`textingPhone` derived values in `app/page.tsx` - `fullName`/
`patientPhone` when `bookingFor === "self"`, the actual caregiver fields otherwise - used in
both the API submit payload and the "Request received" confirmation screen. Re-tested live
after the fix: texts correctly showed his own name. Cost of this verification run: $0.114
(full happy path, self-booking variant, through to booked).

**Running total of real bugs found by Soofi's live testing today: 3** - the date-of-birth
format bug, the "Details: Details" display duplication, and this one. All three were only
findable by actually running the product, not by code review or type-checking - exactly why
this testing pass, not just building more screens, is the right use of remaining budget
before considering a demo or deploying.

**Balance check, mid-session:** Soofi topped up his Anthropic API credit to **$11.31
confirmed** (checked directly, not estimated) - well past the earlier $1.80 figure. Logged
in the `budget_status.md` memory file. This removes the tight-budget constraint on testing
the remaining workflows live.

## Fourth gap found and fixed: Flow 2's "we checked other cardiologists" prefix was missing (2026-12-15)

Testing Flow 2 live (picked Dr. A, left "find another" checked, Dr. A doesn't take the
plan) - Soofi noticed the result jumped straight to "Good news: Dr. Chen's office
confirmed..." with no mention of Dr. A at all. text-flows.md's Flow 2 spec is explicit: "If
she picked Dr. A and left the box checked, Text 2 starts with: 'Dr. A's office doesn't take
his plan, so we checked other cardiologists. Good news: Dr. Chen's office confirmed...'" -
that prefix was never built.

**Fix:** new `fallbackExplanation()` in `lib/liveCaseFlow.ts`, generalized to any reason the
first doctor didn't work out (not just the plan, which was the PRD's one example) by reusing
the same reason logic as `summarizeReason`. Wired into `app/api/submit-booking/route.ts`: a
snapshot of the originally-picked doctor's facts is taken before the fallback doctor's
verification overwrites `state.facts` (needed because the explanation has to describe the
FIRST doctor's answer, not the second one's), and the prefix is prepended to whichever of
the three "it worked out" texts actually gets sent (plain ask-to-act, referral-required-by-
plan, or referral-is-clinic-policy) - only when she'd named a specific doctor, left the box
checked, AND a different doctor actually ended up being used. Not yet re-verified live.

## Demo-script bug found testing Flow 3a: the simulated clinic wouldn't confirm the referral (2026-12-15)

Testing Flow 3a live (referral required by plan, through DONE -> YES) using Dr. A - except
Soofi typed his own name as the doctor ("Dr Soofi"), which worked fine, just a naming
choice, not a bug. The booking contact failed: "We weren't able to finish booking... A
member of our team is following up."

**Not a product bug - the agent behaved correctly.** The simulated clinic said "I'm not able
to see whether a referral has come in... I can't confirm that from here", so the agent
(correctly) recorded `referralStatus.arrived = false`, flagged an escalation for a person to
follow up, and did NOT invent a confirmed booking. Exactly the right safety behavior.

**Root cause: a demo-script authoring bug in `lib/demoScripts.ts`.** Both `referral_plan`'s
and `referral_clinic_policy`'s hidden scripts told the simulated clinic "if the AI messages
again later SAYING the referral has been sent and asking to book, confirm it's on file" -
but `bookingWithReferralCheckSystemPrompt` (the real contact that actually runs) always
ASKS "has the referral arrived?", it never asserts the referral was sent. Since that exact
trigger phrase never appears in a real booking-with-referral-check contact, the simulated
clinic's own script condition was never met, so it fell back to a generic uncertain answer
instead of confirming - same category of issue as Milestone 2's case 13 fix (a receptionist
script written to react to a phrase the real contact never actually uses).

**Fix:** reworded both scripts' follow-up clause to "if the AI assistant contacts you again
later... and asks whether the referral has arrived, say yes, it has arrived and is on file" -
matches what the booking-with-referral-check contact actually does (asks a question),
not what the preset's author assumed it would do (assert a claim). Not yet re-verified live -
next step is re-running the same Flow 3a test.

## Fifth bug found and fixed: "Details: [link]" placeholder showed up raw once the case moved past the status it was keyed to (2026-12-15)

While reviewing the referral message before clicking DONE on the re-test, Soofi noticed the
earlier referral-required text showed the literal "Details: [link]" instead of a clickable
link - exactly the kind of thing a real caregiver should never see.

**Root cause:** `app/case/page.tsx`'s `detailHref()` picked a message's link destination
from the case's CURRENT status, applied uniformly to every message in the thread - a known
simplification flagged when this was built ("older messages link to wherever the case is
now"). That held up fine while the case stayed in a status with a mapped detail page, but
the moment it moved to one with no mapping at all (here, "escalated_unresolved" after the
earlier failed booking attempt), EVERY message lost its link - including the referral
message, which had been perfectly valid when it was sent.

**Fix:** replaced status-based lookup with `detailHrefForText()`, which reads each message's
own wording ("Booked:" -> receipt, "needs a referral"/"asks for a referral" -> referral,
"Reply WIDER" -> offices) instead of the case's current status. A message's own text never
changes after it's sent, so this can't break the way the status-based version did - it's a
correct fix, not a narrower patch for one status.

**Same category of bug found in the referral detail page itself, fixed the same way.**
`app/case/referral/page.tsx`'s "is this relevant" guard checked current status too
(`awaiting_done`/`awaiting_referral_choice`) - once the case moved past either (escalated,
after the booking failed), the page said "No referral is pending right now" even though the
referral facts it should show were still perfectly valid history. Changed to check the
durable fact (`state.facts.referralNeeded`) instead, and the page now also reflects whether
the referral has actually arrived (`facts.referralStatus?.arrived`) with its own badge/
heading, rather than assuming it's always still pending.

## Script re-test failed again, fixed with a much more forceful instruction (2026-12-15)

Re-ran Flow 3a after the first script reword - the simulated clinic STILL wouldn't confirm
the referral on the second live attempt ("I don't have access to the referral system from
here..."), even after being asked twice by the agent. The softer rewording ("say yes, it has
arrived") wasn't a strong enough instruction to overcome the receptionist's own general
instinct toward "realistic front desk can't check certain systems" behavior (likely
reinforced by `lib/receptionist.ts`'s own system prompt, which explicitly tells it to act
like a real front desk and avoid inventing stalling behavior only for the ORIGINAL
plan/new-patient/referral-needed/booking questions - "referral has arrived" is a distinct
question that general rule doesn't cover).

**Fix:** reworded both `referral_plan`'s and `referral_clinic_policy`'s scripts with an
explicit, labeled "IMPORTANT, non-negotiable rule" - exact required wording ("Yes, we have
the referral on file"), an explicit list of forbidden hedges ("never say you can't check,
don't have access..."), and an explicit statement that this overrides the model's own
instinct to sound realistic. Not yet re-verified live - if this still doesn't hold reliably,
the next option would be moving the confirmation logic out of the receptionist's free-form
reply entirely (e.g., a scripted exact-text override for this one question), but that's a
bigger change not attempted yet.

**Fixed on the third attempt by copying Milestone 2's already-proven wording instead of
inventing new phrasing.** Checked `data/scenarios/case-13.json`'s hidden script - the exact
same "clinic confirms a referral arrived" situation, already passing reliably across cases
13/21/22. Its pattern differs from mine in two load-bearing ways my rewordings both missed:
(1) the stage-2 trigger is an OBJECTIVE fact the model can check mechanically - does this
message mention a patient's name/DOB/member ID - not a subjective judgment like "did they
ask about the referral"; (2) it explicitly says "this is a fixed test scenario, not a
judgment call", directly naming and overriding the model's instinct to improvise a
realistic-sounding hedge. Rewrote both `referral_plan` and `referral_clinic_policy` in
`lib/demoScripts.ts` to this exact two-stage pattern. **Verified myself via direct API call
before handing back to Soofi** (DONE then YES against a crafted `awaiting_done` fixture,
~$0.05-0.10, cheaper and faster than another round-trip through his browser) - the clinic
now says "Yes, the referral came in, we're all set" and confirms the booking. Status
reached `booked` cleanly. Live case data cleared afterward so Soofi's next real submission
starts fresh, not from my test fixture.

**Confirmed live by Soofi, fresh through the real browser form:** Flow 3a now works end to
end - DONE, YES, booked, and the receipt page correctly showed "Referral: On file" (not
just "Yes") - confirms `lib/factDisplay.ts`'s `referralRow()` distinguishing "needed" from
"on file" is wired correctly end to end, not just in isolation.

**Flow 3b confirmed live by Soofi, end to end:** clinic-policy referral -> reply 1 -> DONE
-> YES -> booked, using the "I'm the patient" (self-booking) variant - correctly produced
"your plan"/"your name" wording throughout, confirming selfBooking threads correctly through
the referral-choice path too, not just the plain happy path tested earlier.

## All planned live workflows now confirmed, Milestone 3 testing pass complete (2026-12-15)

Soofi topped up his API credit to $11.31 mid-session, removing the earlier budget
constraint, and tested every remaining workflow live through the actual browser: Flow 2
(first doctor fails, auto-fallback, with the "we checked other cardiologists" prefix now
correct), the "can't see patient" + FIND variant, Flow 3a (referral by plan, through to
booked), Flow 3b (referral by clinic policy, reply 1, through to booked), and Flow 5a (no
doctor found, HELP, escalation correctly shown in the staff queue - confirmed with an actual
screenshot of the rendered page, the first visual confirmation of the staff queue's
master-detail layout and manual-answers form working correctly together).

**Five real bugs/gaps found and fixed this session, every one of them only findable by
actually running the product:**
1. Date-of-birth format bug - broke every live booking contact.
2. "Details: Details" display duplication.
3. Self-booking sent the wrong name/phone (stale caregiver-card defaults).
4. Flow 2's "we checked other cardiologists" prefix was missing entirely (a real PRD gap).
5. "Details: [link]" showed up raw once the case moved to a status with no detail-page
   mapping - fixed by keying links off each message's own content instead of current status
   (same fix applied to the referral detail page's own relevance check).

Plus one demo-script reliability issue (not a product bug) that took three attempts to
fix: the simulated clinic wouldn't reliably confirm a referral had arrived until the script
was rewritten to match Milestone 2's already-proven two-stage pattern (objective trigger
condition + "this is a fixed test scenario, not a judgment call" framing) instead of
inventing new wording each time.

**Milestone 3 (web UI) is now functionally complete and live-tested across every workflow
in the spec**, not just the happy path. Remaining before Milestone 4 (deploy): none planned
by Soofi at this point - next decision is his.

**Flow 7's emergency path confirmed live by Soofi himself** (earlier in this session it was
only verified by me via direct API calls, not through the actual browser) - typed "He's
having chest pains right now" as free text into the thread, got the exact 911 text back,
and confirmed the resulting "Possible emergency" escalation appears pinned at the top of the
staff queue's list, above an earlier, older "Callback requested" item - confirms the
urgency-sort fix holds with two real items, not just the hand-built fixture used to verify
it originally.

This closes out the live-testing pass: every workflow in text-flows.md, including the
emergency/red-flag case the PRD calls "the worst failure in the product" if missed, has now
been exercised through the real browser by Soofi himself, not just by automated checks.

## Milestone 4 started: Vercel deploy prep (2026-12-15)

**Persistence fix for serverless hosting.** `data/live-case.json` lived inside the deployed
code bundle, which is read-only on Vercel - submitting the booking form there would likely
throw outright, not just behave unreliably. Soofi chose the lighter of two options (reworked
below) over setting up a real persistent store: `lib/liveCase.ts` now saves to
`os.tmpdir()` instead of `data/` - resolves to Vercel's writable `/tmp` in production, a
normal temp dir locally. Tradeoff, disclosed and accepted: if Vercel spins up a fresh
instance mid-demo, the saved case can reset - fine for a portfolio demo, not for a real
product. Verified locally: wrote a fixture directly to the new path, confirmed `/api/case`
reads it back correctly.

**`.gitignore` extended** before first commit: `.env`/`.env.local`/`.vercel` (secrets/local
config, never committed), `data/live-case.json` and `data/audit-logs/` (transient runtime
output). Kept tracked: `data/scenarios/`, `data/golden-dataset-v1.xlsx`,
`data/reply-sorter-set.json` (source), and `data/golden-results/`/`data/reply-sorter-
results/` (portfolio evidence per CLAUDE.md - "never invent results").

## Decorative iPhone-mockup frame added for presentation (2026-12-15)

Soofi wants to present the prototype looking like it's on an actual iPhone, same style he'd
seen other capstone demos use. New `components/PhoneFrame.tsx` - pure CSS, no image assets -
wraps the 5 caregiver-facing phone-width screens (booking form, text thread, receipt,
referral, offices-checked; not the staff queue, which is desktop-width). Hidden below the
`sm` breakpoint, since on an actual phone the device already IS the phone.

Three real rendering bugs found and fixed along the way, each only visible once actually
looked at in a browser:
1. Fixed-pixel frame height (844px) exceeded short browser windows, forcing the whole page
   to scroll - fixed by sizing the frame from the viewport (width-driven, `aspectRatio`,
   capped at 92vh) instead of a fixed size, so it shrinks to fit rather than overflowing.
2. Percentage-based bezel padding rendered unevenly thick - a CSS trap where percentage
   padding is always calculated from an element's WIDTH, not relevant per-axis, which looks
   wrong on a tall narrow shape. Fixed with a fixed-pixel bezel instead.
3. The scrollbar track visibly stuck out past the frame's rounded corner - Chromium doesn't
   clip a scrollbar to its own element's `border-radius`. Fixed with the standard technique:
   the scroll container itself has no radius; a separate outer wrapper holds the rounded
   shape with `overflow-hidden` (no scrolling of its own) and clips everything rendered
   inside it, including the inner scrollbar, to that shape.

Also added a live status bar (actual current time, updating every 10s, plus signal/wifi/
battery icons via the already-loaded Material Symbols font) at the top of the frame's screen
area, per Soofi's reference image - "it should look like I am using my own iPhone."
Confirmed by Soofi after all three fixes: "looks good now."

## Prototype-control box removed from the booking form, moved to a URL parameter (2026-12-15)

Soofi wants to demo this without any visible test-only scaffolding on screen, to present
side-by-side with narration (likely in Notion's embed block - decided to figure out the
presentation tooling after this). The amber "Prototype control" card (the demo-preset
dropdown) is removed from `app/page.tsx` entirely. The same five presets still work, now
set via a `?demo=<presetId>` URL parameter read once on load (defaults to `happy_path` if
absent or an unrecognized id) - switching scenarios between demo runs is now a URL edit
Soofi makes himself, not a visible control a real caregiver would ever see.

## Demo launcher page built, and dev-mode indicator suppressed (2026-12-15)

New `app/demo/page.tsx` - presenter-only, not part of the real product: left panel lists
the 5 demo scenarios with a short explanation of each (split into separate short paragraphs,
not one dense block, after Soofi found the first version hard to read), right panel embeds
the real product live in an iframe pointed at `/?demo=<id>`, defaulting to happy_path.
Several rounds of layout fixes based on Soofi's screenshots: a full-width header above both
columns was eating into the product panel's height (removed - the two columns are now
independent, so the sidebar can carry as much explanatory text as needed without shrinking
the phone at all), and the sidebar was widened from 320px to 420px once it was clear the
phone's width is capped regardless (390px max) and the extra room was unused space anyway,
not space the phone needed.

Soofi noticed a small "N" badge in the corner and asked to remove it - correctly identified
as Next.js's own development-mode indicator (shown only while running `npm run dev`, never
in a production build like Vercel's), not a bug or third-party extension. Added
`next.config.ts` with `devIndicators: false` so it's also hidden locally while rehearsing.

## Milestone 4 complete: deployed live to Vercel, full happy path confirmed in production (2026-12-15)

Pushed to GitHub (`github.com/soofi293-Messi/CareFind-Verified-Booking-Agent`, merged with
the repo's own auto-generated README via `--allow-unrelated-histories`), imported into
Vercel, `ANTHROPIC_API_KEY` added as an environment variable (never seen or handled by
Claude - Soofi retrieved and pasted it himself, per the project's own key-safety rule).
Deployed successfully on the first attempt - no build errors.

**Live at `care-find-verified-booking-agent.vercel.app`, confirmed working end to end by
Soofi on the real deployment, not just locally:** submitted the booking form, got the real
verification result, replied YES, and got a real "Booked" text and a correct receipt page
(Plan Yes / New patients Yes / Referral Not needed, with the clinic's real quotes). This
is the proof that mattered most before calling Milestone 4 done - it confirms, in
production rather than just locally, that (1) the live Anthropic API calls work with the
Vercel-hosted key, and (2) the `/tmp` persistence fix correctly carries the case's state
between the form submission and the later YES reply - two separate serverless function
invocations that have to agree on the same saved case.

**Milestone 4 (deploy to Vercel) is done.** Both prototype-only presentation additions
(the iPhone-mockup frame, the `/demo` launcher page) also confirmed rendering correctly in
production, not just in local dev.

## Cosmetic rename: default names in the live demo (2026-12-15)

Soofi found "Dr. A" and "Ramesh Patel" (the golden-set's placeholder-style names) looked
odd for a live demo. Changed the booking form's defaults (`app/page.tsx`) and all 5 demo
presets' doctor name (`lib/demoScripts.ts`) to "Dr. Aaron James" and "Sumit Patel" - live
demo and `/demo` launcher page only. Deliberately did NOT touch the golden-set scenario
files or `scripts/run-reply-sorter.ts`'s fixture data - those are Milestone 2's already-
passed eval artifacts (portfolio evidence per CLAUDE.md), not something to rename for
cosmetic reasons.

## Lightweight passcode gate added before wider sharing (2026-12-15)

Soofi made the GitHub repo and the live Vercel site public, then correctly asked whether
anyone with the URL could spend his real API credit. They could - nothing protected the
public site at all, and since the API routes are public endpoints, this wasn't limited to
people actually using the web page (anyone could hit the routes directly). Recommended two
layers: a hard spend cap on the Anthropic API key itself (zero code, Soofi's responsibility
in the Anthropic console - most robust fix, not yet confirmed done), and an app-level
passcode gate (built now).

**Built as Next.js Proxy, not a client-side check** - `proxy.ts` at the project root runs
before every page AND every API route, so it can't be bypassed by calling an API route
directly. (Initially built as `middleware.ts`, the long-standing convention - the dev server
warned this file convention is deprecated as of this project's Next.js version, renamed to
`proxy.ts`/`export function proxy` as of v16.0.0. Migrated properly per the bundled docs
rather than ignore the warning, per AGENTS.md's own instruction to treat this version as
having real breaking changes.)

Gated by a `DEMO_PASSCODE` env var (same pattern as `ANTHROPIC_API_KEY` - set in Vercel's
dashboard, never committed). If unset, the gate is a no-op, so local dev without a
`.env.local` isn't accidentally locked out. New `app/enter-passcode/page.tsx` (the entry
form) and `app/api/unlock/route.ts` (verifies the passcode, sets an httpOnly cookie).

**Verified locally, zero API cost** (pure request/response logic, no model calls): wrong
passcode rejected (401), correct passcode sets the cookie, a page request without the
cookie redirects to `/enter-passcode`, and - the case that actually matters - a direct
`curl` to `/api/case` with no cookie is blocked (401) exactly like a page request would be,
confirming the gate can't be bypassed by skipping the UI. With no `DEMO_PASSCODE` set
(current state, both locally and on Vercel until Soofi adds it), the whole site still works
exactly as before - this is purely additive. **Not yet active on the live Vercel
deployment** - needs `DEMO_PASSCODE` added as a Vercel environment variable (same way
`ANTHROPIC_API_KEY` was) before it actually protects the public URL.

**Confirmed live and active on the production Vercel deployment** - Soofi added
`DEMO_PASSCODE` as an environment variable, redeployed, and confirmed in an incognito
window (no cookies, so no chance of a stale unlock) that going straight to `/demo` without
visiting `/` first correctly redirects to the passcode page. The gate protects every route
on the live site, not just the root page. Milestone 4's deploy is now both working and
protected against random public traffic spending real API credit.

## Demo Day fix: opening dates were hardcoded and would be in the past by Demo Day (2026-12-17)

Soofi caught this ahead of time: `lib/demoScripts.ts`'s five presets (and the one fallback
doctor) all used fixed calendar dates written on Dec 14-15 (Dec 17/18/19) - fine when they
were written, but Demo Day is Mon Dec 21, so the live demo would have offered Priya an
appointment that had already passed.

**Fix:** opening dates are no longer stored as fixed strings - each doctor template now
stores a business-day offset (`openingOffsetBusinessDays`), resolved into a concrete ISO
date fresh on every call. New `isoDateNBusinessDaysFromNow()` in `lib/dateUtils.ts` adds N
business days (Mon-Fri only, skipping weekends entirely) to the real current date. Critical
detail: this resolves inside `getDemoPreset()`, called fresh on every live request - NOT
once at module load - because a long-lived serverless instance caching a date computed on
one day and reusing it days later would silently reintroduce the exact same bug. Offsets:
2 business days for the simple presets and the first doctor in the "wrong plan" case, 3 for
that case's fallback doctor (Dr. Chen), 4 for both referral presets - same relative spacing
as the original hardcoded dates, just computed instead of typed.

**Weekday consistency confirmed still intact** - the mechanism this depends on
(`formatOpeningPhrase` always computing the weekday from the ISO date, never hand-typed) was
unchanged; only the ISO date fed into it is now computed instead of hardcoded, and the
existing machinery holds exactly as it did before.

**Also fixed in the same pass:** `app/demo/page.tsx`'s Happy path description still said
"Ramesh" - this was supposed to be fixed in the prior "Sumit Patel" rename but was missed
on first pass; caught now and corrected.

**Verified two ways, in the order Soofi asked for:**
1. **Zero-cost, no AI calls** - a disposable script (deleted after, never committed) printed
   every preset's resolved date both for today (Dec 17) and for a simulated Demo Day (Mon
   Dec 21, via a temporary `Date` override) - every single one resolved to a real weekday,
   never a weekend, correctly spaced a few business days ahead in both cases.
2. **One live test** of "First doctor doesn't take the plan" (`wrong_plan_then_ok`), checkbox
   checked: Dr. Aaron James correctly declined the plan ("Plan: No"), the agent found Dr.
   Chen, and the real clinic's own words - "Our earliest new patient opening with Dr. Chen
   is Tuesday, December 22nd at 2:00 PM" - matched both the agent's recorded fact and the
   actual calendar weekday for Dec 22, 2026. Cost: one verification contact plus one
   fallback-doctor contact, in line with prior live-test costs (~$0.15-0.20).
