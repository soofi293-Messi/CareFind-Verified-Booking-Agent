// One place for model names and pricing, per CLAUDE.md.
export const MODELS = {
  agent: "claude-sonnet-5-5",
  receptionist: "claude-haiku-5-5",
  replySorter: "claude-haiku-5-5",
  // The golden-set AI reviewer (judges coverage-promise/groundedness/etc.) - separate from
  // replySorter above, which is a different job (Batch 5's free-text classification).
  // Set to Sonnet 2026-12-14 at Soofi's request, to test whether it's less prone to the
  // noisy-reviewer pattern Haiku showed (flagging things as unverifiable, contradicting its
  // own stated verdict, etc.) - see DECISIONS.md for the measured cost difference.
  reviewer: "claude-sonnet-5-5",
} as const;

// Pricing isn't published yet for the 5.5 generation (platform.claude.com/docs/en/pricing
// 404s as of 2026-12-14). These numbers carry over the prior Sonnet/Haiku tier pricing as a
// stand-in so the prototype can show a cost estimate. Confirm against the Anthropic console
// billing page before trusting this for anything beyond a rough sanity check.
export const PRICING_PER_MILLION_TOKENS: Record<string, { input: number; output: number }> = {
  "claude-sonnet-5-5": { input: 3, output: 15 },
  "claude-haiku-5-5": { input: 1, output: 5 },
};

// A "turn" is one (agent sends a message to the clinic -> clinic replies) exchange. Tool
// calls the agent makes in between don't count against this — only back-and-forth with the
// clinic does.
export const MAX_CLINIC_CONTACT_TURNS = 6;

// Safety valve so a tool-call loop (agent calling record_fact repeatedly without ever
// sending a message) can't run away and burn budget silently.
export const MAX_MODEL_CALLS_PER_CONTACT = 20;
