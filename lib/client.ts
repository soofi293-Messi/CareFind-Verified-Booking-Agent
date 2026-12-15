import Anthropic from "@anthropic-ai/sdk";

// Reads ANTHROPIC_API_KEY from the environment. Never print or persist the key.
export const anthropic = new Anthropic();
