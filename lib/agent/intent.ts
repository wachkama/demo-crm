import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { createIntentModel, hasLlmConfigured } from "@/lib/agent/llm";

export type ChatIntent = "greeting" | "clarify" | "refund_request";

const GREETING_ONLY =
  /^(hi|hello|hey|howdy|good\s+(morning|afternoon|evening)|greetings)[\s!.?,]*$/i;

const REFUND_SIGNALS =
  /\b(refund|return|money\s*back|send\s*back|exchange|replacement|reimburse|chargeback)\b/i;

const PROBLEM_SIGNALS =
  /\b(broken|damaged|defective|cracked|not\s+working|doesn'?t\s+work|wrong\s+item|missing|never\s+(arrived|received|came)|late\s+delivery|cancel|opened|faulty|leak|stain|torn)\b/i;

const ORDER_CONTEXT =
  /\b(ord-|order\s*#?\s*\d|my\s+order|this\s+order|the\s+order|item|product|package|delivery|shipment)\b/i;

export interface IntentContext {
  customerId: string;
  orderId: string;
  priorAssistantCount: number;
}

/** True when we should greet/clarify instead of running the policy engine. */
export function shouldDeferDecision(intent: ChatIntent): boolean {
  return intent === "greeting" || intent === "clarify";
}

export function classifyIntentHeuristic(message: string, priorAssistantCount: number): ChatIntent {
  const trimmed = message.trim();
  if (!trimmed) return "clarify";

  if (GREETING_ONLY.test(trimmed)) return "greeting";

  if (PROBLEM_SIGNALS.test(trimmed)) {
    return "refund_request";
  }

  if (REFUND_SIGNALS.test(trimmed)) {
    if (
      /^refund\s+my\s+order\.?$/i.test(trimmed) ||
      (trimmed.length < 40 && !ORDER_CONTEXT.test(trimmed))
    ) {
      return "clarify";
    }
    return "refund_request";
  }

  // After the assistant has engaged, substantive replies proceed to evaluation.
  if (priorAssistantCount >= 2 && trimmed.length >= 12) {
    if (ORDER_CONTEXT.test(trimmed) || PROBLEM_SIGNALS.test(trimmed)) {
      return "refund_request";
    }
  }

  if (trimmed.length < 30) {
    return priorAssistantCount === 0 ? "greeting" : "clarify";
  }

  if (ORDER_CONTEXT.test(trimmed)) return "refund_request";

  return "clarify";
}

async function classifyIntentWithLlm(
  message: string,
  ctx: IntentContext
): Promise<ChatIntent> {
  const model = createIntentModel();
  const system = new SystemMessage(
    `Classify the customer's message intent for a refund support chat.
Customer: ${ctx.customerId}, order under review: ${ctx.orderId}.
Reply with exactly one word: greeting, clarify, or refund_request.
- greeting: salutations only, no refund issue described yet.
- clarify: vague or incomplete — needs more detail before policy evaluation.
- refund_request: customer wants a refund/return or describes a problem with their order.`
  );
  const ai = await model.invoke([system, new HumanMessage(message)]);
  const raw = typeof ai.content === "string" ? ai.content.trim().toLowerCase() : "";
  if (raw.includes("refund_request")) return "refund_request";
  if (raw.includes("greeting")) return "greeting";
  if (raw.includes("clarify")) return "clarify";
  return classifyIntentHeuristic(message, ctx.priorAssistantCount);
}

export async function resolveIntent(
  message: string,
  ctx: IntentContext
): Promise<ChatIntent> {
  const heuristic = classifyIntentHeuristic(message, ctx.priorAssistantCount);

  if (heuristic === "refund_request" || heuristic === "greeting") {
    return heuristic;
  }

  // Longer messages that mention orders or problems should not stall on clarify.
  if (message.trim().length > 50 && (ORDER_CONTEXT.test(message) || PROBLEM_SIGNALS.test(message))) {
    return "refund_request";
  }

  if (hasLlmConfigured()) {
    try {
      return await classifyIntentWithLlm(message, ctx);
    } catch {
      return heuristic;
    }
  }

  return heuristic;
}
