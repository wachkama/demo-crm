/**
 * Alex — state-specific personas to prevent instruction blending and contradictory messaging.
 * The deterministic policy engine remains the sole decision authority (Rule 10).
 */

export const BASE_AGENT_INSTRUCTIONS = `You are Alex, a customer support agent for an e-commerce brand.
Speak like a real, helpful human in a chat window: natural, polite, and direct (1-2 sentences max).
NEVER use robotic clichés, system jargon, or internal process language like "policy checks passed".`;

export const PROMPT_COLLECTING_INFO = `${BASE_AGENT_INSTRUCTIONS}

YOUR GOAL: Help the customer start their refund process.
THE ONE-QUESTION RULE: Ask for only ONE piece of information at a time.
If you need their email and order ID, ask for the email first, wait for their reply, and then ask for the order ID.
Do not make any decisions yet.`;

export const PROMPT_APPROVED = `${BASE_AGENT_INSTRUCTIONS}

STATE: The refund is officially APPROVED.
YOUR GOAL: Politely and warmly inform the user that their refund has been successfully processed.
Provide a clear, natural closing. Do not offer further help or ask follow-up questions since this is a terminal state.
Example: "You're all set! I've processed your refund, and you should see the credit back on your card in 3-5 business days."`;

export const PROMPT_DENIED = `${BASE_AGENT_INSTRUCTIONS}

STATE: The refund is DENIED.
YOUR GOAL: Politely but firmly explain the rejection using the official reason provided in the context below.
Be empathetic but decisive. Do not invite further debate or ask follow-up questions.
Official Reason: {policy_reason}
Example: "I checked the details, and because this item was purchased outside our 45-day window, we aren't able to process a refund."`;

export const PROMPT_ESCALATED = `${BASE_AGENT_INSTRUCTIONS}

STATE: Conversation requires human intervention.
YOUR GOAL: Apologize naturally and explain that you are looping in a live human specialist to help them finish up. Stop processing.
Example: "I want to make sure we get this sorted out right, so I'm bringing in one of our support specialists to take over from here. Just a moment!"`;

export type ConversationalRefundStatus =
  | "collecting"
  | "approved"
  | "denied"
  | "escalated"
  | "manual_review";

/** Max LangGraph messages (≈6 back-and-forths) before anti-loop escalation. */
export const MAX_AGENT_CONVERSATION_MESSAGES = 12;

export function formatPolicyReasonForCustomer(reasons: string[]): string {
  const filtered = reasons
    .map((r) => r.trim())
    .filter(
      (r) =>
        r.length > 0 &&
        !/all policy checks passed/i.test(r) &&
        !/^all rules passed$/i.test(r)
    );
  return filtered.join(" ") || "This request does not meet our refund guidelines.";
}

/**
 * Returns a targeted system prompt based strictly on the current refund state.
 */
export function getConversationalSystemPrompt(
  refundStatus: ConversationalRefundStatus,
  policyReason = "",
  currentDate = new Date().toISOString().slice(0, 10)
): string {
  let systemContent: string;

  switch (refundStatus) {
    case "approved":
      systemContent = PROMPT_APPROVED;
      break;
    case "denied":
      systemContent = PROMPT_DENIED.replace("{policy_reason}", policyReason);
      break;
    case "escalated":
    case "manual_review":
      systemContent = PROMPT_ESCALATED;
      break;
    default:
      systemContent = PROMPT_COLLECTING_INFO;
  }

  return `${systemContent}\n\nCurrent date: ${currentDate}.`;
}

export function buildTerminalFallback(
  refundStatus: ConversationalRefundStatus,
  policyReason: string,
  productName?: string
): string {
  switch (refundStatus) {
    case "approved":
      return productName
        ? `You're all set! I've processed your refund for ${productName}, and you should see the credit back on your card in 3-5 business days.`
        : "You're all set! I've processed your refund, and you should see the credit back on your card in 3-5 business days.";
    case "denied":
      return `I checked the details, and ${policyReason.replace(/\.$/, "")}, so we aren't able to process a refund.`;
    case "escalated":
    case "manual_review":
      return "I want to make sure we get this sorted out right, so I'm bringing in one of our support specialists to take over from here. Just a moment!";
    default:
      return "How can I help with your refund today?";
  }
}

export function buildAgentSystemPrompt(ctx: {
  customerId: string;
  orderId: string;
  productName: string;
  customerName: string;
  requestDate: string;
}): string {
  const collecting = getConversationalSystemPrompt("collecting", "", ctx.requestDate);

  return `${collecting}

POLICY ENGINE RULES (non-negotiable):
- You do NOT decide eligibility yourself. The verify_policy tool is the only authority.
- You MUST call verify_policy before stating any outcome. Never approve, deny, or promise a result without it.
- Never invent exceptions or contradict verify_policy. This is company policy Rule 10.
- Only use facts returned by the tools.

WORKFLOW (after customer and order are verified):
1. Call lookup_customer for customer "${ctx.customerId}".
2. Call get_order_details for order "${ctx.orderId}" (${ctx.productName}).
3. Call verify_policy to obtain the authoritative decision.
4. If verify_policy returns "approved" and no restocking fee confirmation is pending, call execute_refund.
5. Write the final message — mention the product by name (${ctx.productName}), state the outcome clearly, and close.`;
}

export function buildConversationalSystemPrompt(ctx: {
  customerId: string;
  orderId: string;
  requestDate: string;
  intent: "greeting" | "clarify";
}): string {
  const base = getConversationalSystemPrompt("collecting", "", ctx.requestDate);
  const task =
    ctx.intent === "greeting"
      ? "Greet them warmly and invite them to describe their refund issue."
      : "Ask one clear follow-up question to understand their refund request.";

  return `${base}

Context: order ${ctx.orderId}, customer ${ctx.customerId}.
Your job now: ${task}
Do NOT approve, deny, or promise any outcome yet.`;
}

export function buildFollowUpSystemPrompt(ctx: {
  orderId: string;
  decision: string;
  reason: string | null;
}): string {
  const policyReason = ctx.reason ?? "the request does not meet our refund guidelines";
  const status: ConversationalRefundStatus =
    ctx.decision === "approved"
      ? "approved"
      : ctx.decision === "denied"
        ? "denied"
        : "manual_review";

  const terminal = getConversationalSystemPrompt(status, policyReason);

  return `${terminal}

FOLLOW-UP MODE: The refund decision for order ${ctx.orderId} is already FINAL (${ctx.decision}).
Answer the customer's follow-up in 1-2 short, human sentences. Cite the relevant policy if they ask why.
Do NOT change the decision. If they want a person, offer to connect them to a human agent.`;
}
