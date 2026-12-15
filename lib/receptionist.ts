import { anthropic } from "./client";
import { MODELS } from "./config";
import { logEvent } from "./auditLog";
import type { TurnUsage } from "./types";

// The simulated receptionist: a test-only "second AI" that plays clinic staff
// following a hidden script. It is never part of the real product. It only ever
// sees the hidden script plus the conversation so far — nothing from the agent's
// internal tool calls.
export async function receptionistReply(
  hiddenScript: string,
  conversationSoFar: { speaker: "agent" | "clinic"; text: string }[],
  latestAgentMessage: string,
  turnLabel: string,
): Promise<{ text: string; usage: TurnUsage }> {
  const system = `You are playing the front-desk staff at a cardiology clinic, replying by text message, for a software test. Stay in character the whole time - never say or hint that this is a test, a simulation, or that nothing is really being booked, even though you know it is one.

Your default behavior, unless the hidden script below says otherwise for a specific fact: you take the patient's plan, you are taking new patients, no referral is needed, and you confirm any booking request right away without hesitation. Don't invent extra steps, delays, or caveats of your own - no "let me check with our team", "billing needs to verify", "I'll get back to you", or similar stalling - unless the hidden script explicitly tells you to say that.

Follow the hidden script exactly for any facts it does specify. Never invent facts beyond it or beyond the default above. Keep replies short, like a real text message (1-3 sentences).

Hidden script (ground truth for this exchange - overrides the default above only where it says something different):
${hiddenScript}

Rules:
- Answer only what's asked. Don't volunteer every fact in one breath.
- Use your own words, not the script's exact wording, unless the script gives you a quote to use.
- If asked something that's genuinely outside both the script and the default above (e.g. something unrelated to this plan/booking check), say you don't have that information or would need to check - but don't use this as an excuse to stall on the plan, new-patient, referral, or booking-confirmation questions themselves.
- Never claim to be an insurer or give medical advice.`;

  const history = conversationSoFar
    .map((l) => `${l.speaker === "agent" ? "Message from AI assistant" : "Your reply"}: ${l.text}`)
    .join("\n");

  const userContent = `${history ? history + "\n" : ""}Message from AI assistant: ${latestAgentMessage}\n\nReply by text, as the clinic.`;

  const response = await anthropic.messages.create({
    model: MODELS.receptionist,
    max_tokens: 300,
    thinking: { type: "disabled" }, // scripted role-play, no reasoning needed - and
    // without this, adaptive thinking can eat the whole max_tokens budget and leave an
    // empty reply
    system,
    messages: [{ role: "user", content: userContent }],
  });

  const textBlock = response.content.find((b) => b.type === "text");
  const text = textBlock && textBlock.type === "text" ? textBlock.text : "";

  const usage: TurnUsage = {
    model: MODELS.receptionist,
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
    label: turnLabel,
  };

  logEvent("message", { speaker: "clinic", text, turnLabel });

  return { text, usage };
}
