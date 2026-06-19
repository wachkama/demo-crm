import type { BaseMessage } from "@langchain/core/messages";
import type { AgentDecision } from "@/lib/types";
import { MAX_AGENT_CONVERSATION_MESSAGES } from "@/lib/prompts/system";
import { isAIMessage } from "@langchain/core/messages";

export type AgentRoute = "tools" | "finalize";
export type ToolsRoute = "agent" | "finalize";

const TERMINAL_STATUSES = new Set<AgentDecision["decision"]>([
  "approved",
  "denied",
  "manual_review",
]);

/**
 * After the agent node: tool calls → tools; terminal refund status → finalize.
 * Anti-loop: message budget exceeded → finalize (escalation handled there).
 */
export function routeAfterAgent(state: {
  messages: BaseMessage[];
  refundStatus?: AgentDecision["decision"] | null;
  requiresHumanEscalation?: boolean;
}): AgentRoute {
  const messages = state.messages;
  const last = messages[messages.length - 1];

  if (state.requiresHumanEscalation) {
    return "finalize";
  }

  if (state.refundStatus && TERMINAL_STATUSES.has(state.refundStatus)) {
    return "finalize";
  }

  if (messages.length > MAX_AGENT_CONVERSATION_MESSAGES) {
    return "finalize";
  }

  if (isAIMessage(last) && (last.tool_calls?.length ?? 0) > 0) {
    return "tools";
  }

  return "finalize";
}

/**
 * Anti-loop guardrail: after tools run, loop back to agent unless the
 * conversation has exceeded the message budget → force conclusion.
 */
export function routeAfterTools(state: { messages: BaseMessage[] }): ToolsRoute {
  if (state.messages.length > MAX_AGENT_CONVERSATION_MESSAGES) {
    return "finalize";
  }
  return "agent";
}

export function shouldEscalateForLoop(messageCount: number): boolean {
  return messageCount > MAX_AGENT_CONVERSATION_MESSAGES;
}
