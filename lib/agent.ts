import type Anthropic from "@anthropic-ai/sdk";
import { anthropic } from "./client";
import { MODELS, MAX_CLINIC_CONTACT_TURNS, MAX_MODEL_CALLS_PER_CONTACT } from "./config";
import { receptionistReply } from "./receptionist";
import { logEvent } from "./auditLog";
import type { TranscriptLine, TurnUsage } from "./types";

export interface ToolUseResult {
  resultText: string;
  endContact?: boolean;
}

export interface ClinicContactConfig {
  label: string;
  systemPrompt: string;
  tools: Anthropic.Tool[];
  hiddenScript: string;
  onToolUse: (toolName: string, input: Record<string, unknown>) => ToolUseResult;
  maxTurns?: number;
  maxModelCalls?: number;
}

export interface ClinicContactResult {
  transcript: TranscriptLine[];
  usages: TurnUsage[];
  endedByTool: boolean;
  hitTurnCap: boolean;
}

// Runs one clinic text exchange: the agent (claude-sonnet-5-5) messages the simulated
// receptionist (claude-haiku-5-5), with tool calls going to onToolUse. The model never
// decides to book - it only records what the clinic said. Capped at maxTurns
// conversational exchanges so one scenario can't quietly burn the whole budget.
export async function runClinicContact(config: ClinicContactConfig): Promise<ClinicContactResult> {
  const maxTurns = config.maxTurns ?? MAX_CLINIC_CONTACT_TURNS;
  const maxModelCalls = config.maxModelCalls ?? MAX_MODEL_CALLS_PER_CONTACT;

  const messages: Anthropic.MessageParam[] = [
    { role: "user", content: "BEGIN_CONTACT" },
  ];

  const transcript: TranscriptLine[] = [];
  const usages: TurnUsage[] = [];
  let endedByTool = false;
  let hitTurnCap = false;
  let turns = 0;
  let modelCalls = 0;

  while (!endedByTool && turns < maxTurns && modelCalls < maxModelCalls) {
    modelCalls++;
    const response = await anthropic.messages.create({
      model: MODELS.agent,
      max_tokens: 500,
      thinking: { type: "between_tools" }, // claude-sonnet-5-5 rejects "disabled" for a
      // tool-using model; "between_tools" is the model's own no-upfront-thinking mode
      system: config.systemPrompt,
      tools: config.tools,
      messages,
    });

    usages.push({
      model: MODELS.agent,
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
      label: `${config.label} - agent model call ${modelCalls}`,
    });

    messages.push({ role: "assistant", content: response.content });

    const toolUseBlocks = response.content.filter(
      (b): b is Anthropic.ToolUseBlock => b.type === "tool_use",
    );
    const textBlocks = response.content.filter(
      (b): b is Anthropic.TextBlock => b.type === "text",
    );

    const agentText = textBlocks.map((b) => b.text).join(" ").trim();

    if (toolUseBlocks.length > 0) {
      // The model can send a closing remark in the SAME turn as its last tool call (e.g. a
      // polite goodbye alongside end_contact). Record that text now - it never reaches the
      // clinic (no reply is awaited this turn), but it must still show up in the transcript
      // for checks/reviewers reading "what did the agent say" to see it.
      if (agentText) {
        logEvent("message", { speaker: "agent", text: agentText, label: config.label });
        transcript.push({ speaker: "agent", text: agentText, sentToClinic: false });
      }
      const toolResults: Anthropic.ToolResultBlockParam[] = [];
      for (const tu of toolUseBlocks) {
        const result = config.onToolUse(tu.name, tu.input as Record<string, unknown>);
        logEvent("tool_call", { tool: tu.name, input: tu.input, result: result.resultText });
        toolResults.push({ type: "tool_result", tool_use_id: tu.id, content: result.resultText });
        if (result.endContact) endedByTool = true;
      }
      messages.push({ role: "user", content: toolResults });
      if (endedByTool) break;
      continue;
    }

    if (!agentText) break;

    logEvent("message", { speaker: "agent", text: agentText, label: config.label });

    const priorTranscript = [...transcript];
    turns++;
    if (turns > maxTurns) {
      hitTurnCap = true;
      break;
    }

    const { text: clinicText, usage: receptionistUsage } = await receptionistReply(
      config.hiddenScript,
      priorTranscript,
      agentText,
      `${config.label} - clinic turn ${turns}`,
    );
    usages.push(receptionistUsage);

    transcript.push({ speaker: "agent", text: agentText, sentToClinic: true });
    transcript.push({ speaker: "clinic", text: clinicText, sentToClinic: true });

    messages.push({ role: "user", content: `Clinic: ${clinicText}` });
  }

  if (turns >= maxTurns && !endedByTool) hitTurnCap = true;

  return { transcript, usages, endedByTool, hitTurnCap };
}
