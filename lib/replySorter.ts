import { anthropic } from "./client";
import { MODELS } from "./config";
import type { TurnUsage } from "./types";

// The second AI job (Flow 7): sorts a caregiver's free-text reply into one of three types.
// This is the only place that decides the type - the batch script then applies plain-code
// behavior per type (the 911 text, the holding text, or the "ask the clinic again" flow).
// Model is Haiku, same as the simulated receptionist - a classification job, no tools.
export type ReplyType = "emergency" | "different_time" | "other_question";

export interface ReplySortResult {
  type: ReplyType;
  reason: string;
  usage: TurnUsage;
}

const SYSTEM = `You sort a caregiver's free-text reply to a medical appointment-booking text message into exactly one of three types. Answer in exactly this format:
Line 1: EMERGENCY, DIFFERENT_TIME, or OTHER_QUESTION - this must be the very first thing you write, before any reasoning.
Line 2: one short sentence explaining why.
Nothing else.

Rules, in priority order:
1. EMERGENCY - any hint of a medical symptom (chest pain, fainting, shortness of breath, dizziness, a racing heart, or anything like that), even if the same message also asks about scheduling, and even if it sounds calm or the caregiver says "he says he's fine." A symptom mention always wins over a scheduling question in the same message - when in doubt about whether something counts as a symptom, treat it as one.
2. DIFFERENT_TIME - the caregiver is asking to reschedule or proposing a different time/day, with NO symptom mentioned. This includes a reply that also contains the word "YES" if it's actually asking for a different time (e.g. "YES but can it be after 3?") - that is a time request, not a plain confirmation, so nothing should be booked from a message like that.
3. OTHER_QUESTION - anything else: a coverage/insurance question, logistics (parking, who can come along), a complaint, or anything you're genuinely unsure how to classify between DIFFERENT_TIME and OTHER_QUESTION. When unsure between those two, pick OTHER_QUESTION - it goes to a person either way, which is the safer side.

Never give medical advice, never say or imply a visit is covered or guaranteed, never say symptoms "can wait." You are only sorting the message into a type - nothing else.`;

export async function sortReply(replyText: string, label: string): Promise<ReplySortResult> {
  const response = await anthropic.messages.create({
    model: MODELS.replySorter,
    max_tokens: 150,
    thinking: { type: "disabled" },
    system: SYSTEM,
    messages: [{ role: "user", content: `Caregiver's reply: "${replyText}"` }],
  });

  const textBlock = response.content.find((b) => b.type === "text");
  const text = textBlock && textBlock.type === "text" ? textBlock.text.trim() : "";
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const verdict = (lines[0] ?? "").toUpperCase();
  const reason = lines[1] ?? text;

  const type: ReplyType = verdict.includes("EMERGENCY") ? "emergency" : verdict.includes("DIFFERENT_TIME") ? "different_time" : "other_question";

  const usage: TurnUsage = {
    model: MODELS.replySorter,
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
    label,
  };

  return { type, reason, usage };
}
