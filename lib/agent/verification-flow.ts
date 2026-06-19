import { prisma } from "@/lib/db";
import { hasLlmConfigured, createConversationalModel } from "@/lib/agent/llm";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { persistAndEmitLog } from "@/lib/events/log-bus";

export type VerificationPhase = "identity" | "order_select" | "order_confirm" | "ready";

const AFFIRMATIVE =
  /^(yes|yeah|yep|yup|correct|that's me|that is me|sure|absolutely|hi yes|yes,? that'?s me)\b/i;
const AFFIRMATIVE_LOOSE =
  /\b(yes|yeah|yep|yup|correct|that's me|that is me|sure|absolutely)\b/i;
const NEGATIVE = /^(no|nope|not me|wrong person|incorrect)\b/i;
const ORDER_ID = /\b(ORD-[A-Z0-9-]+)\b/i;

export function isAffirmative(message: string): boolean {
  const t = message.trim();
  return AFFIRMATIVE.test(t) || AFFIRMATIVE_LOOSE.test(t);
}

export function isNegative(message: string): boolean {
  return NEGATIVE.test(message.trim());
}

export interface VerificationContext {
  sessionId: string;
  customerId: string;
  customerName: string;
  message: string;
  identityVerified: boolean;
  confirmedOrderId: string | null;
  pendingOrderId: string | null;
}

export function getVerificationPhase(ctx: VerificationContext): VerificationPhase {
  if (!ctx.identityVerified) return "identity";
  if (!ctx.confirmedOrderId) {
    return ctx.pendingOrderId ? "order_confirm" : "order_select";
  }
  return "ready";
}

function extractOrderId(message: string): string | null {
  const match = message.match(ORDER_ID);
  return match ? match[1].toUpperCase() : null;
}

export async function resolveVerificationState(
  sessionId: string,
  customerId: string,
  message: string
): Promise<{
  phase: VerificationPhase;
  identityVerified: boolean;
  confirmedOrderId: string | null;
  pendingOrderId: string | null;
  customerName: string;
  /** Set when this message advanced the verification step (e.g. yes → order_select). */
  advancedTo: VerificationPhase | null;
}> {
  const customer = await prisma.customer.findUnique({ where: { id: customerId } });
  if (!customer) throw new Error("Customer not found");

  const session = await prisma.refundSession.findUnique({ where: { id: sessionId } });
  if (!session) throw new Error("Session not found");

  let identityVerified = session.identityVerified;
  let confirmedOrderId = session.confirmedOrderId;
  let pendingOrderId = session.pendingOrderId;
  const trimmed = message.trim();
  let advancedTo: VerificationPhase | null = null;

  if (!identityVerified) {
    if (isAffirmative(trimmed)) {
      identityVerified = true;
      advancedTo = "order_select";
    }
  } else if (!confirmedOrderId) {
    if (pendingOrderId) {
      if (isAffirmative(trimmed)) {
        confirmedOrderId = pendingOrderId;
        pendingOrderId = null;
        advancedTo = "ready";
      } else if (isNegative(trimmed)) {
        pendingOrderId = null;
        advancedTo = "order_select";
      }
    } else {
      const mentioned = extractOrderId(trimmed);
      if (mentioned) {
        const order = await prisma.order.findUnique({ where: { id: mentioned } });
        if (order && order.customerId === customerId) {
          pendingOrderId = order.id;
          advancedTo = "order_confirm";
        }
      }
    }
  }

  await prisma.refundSession.update({
    where: { id: sessionId },
    data: {
      identityVerified,
      confirmedOrderId: confirmedOrderId ?? null,
      pendingOrderId: pendingOrderId ?? null,
    },
  });

  const ctx: VerificationContext = {
    sessionId,
    customerId,
    customerName: customer.fullName,
    message,
    identityVerified,
    confirmedOrderId,
    pendingOrderId,
  };

  return {
    phase: getVerificationPhase(ctx),
    identityVerified,
    confirmedOrderId,
    pendingOrderId,
    customerName: customer.fullName,
    advancedTo,
  };
}

/** True when this turn should only advance verification — not run the refund agent. */
export function shouldHandleVerificationTurn(verification: {
  phase: VerificationPhase;
  advancedTo: VerificationPhase | null;
}): boolean {
  return verification.advancedTo !== null || verification.phase !== "ready";
}

function buildVerificationFallback(
  phase: VerificationPhase,
  ctx: { customerName: string; pendingOrderId: string | null },
  productName?: string
): string {
  switch (phase) {
    case "identity":
      return `Hi! I'm Alex. Just to confirm — am I speaking with ${ctx.customerName}?`;
    case "order_select":
      return `Thanks, ${ctx.customerName.split(" ")[0]}. Which order would you like to refund? Please share the order number (e.g. ORD-001).`;
    case "order_confirm":
      return `Got it — order **${ctx.pendingOrderId}**${productName ? ` (${productName})` : ""}. Is that the one you'd like refunded?`;
    case "ready":
      return `Thanks, ${ctx.customerName.split(" ")[0]}. I've confirmed your order. What's the issue with your purchase — for example, damaged item, wrong product, or late delivery?`;
    default:
      return `Thanks — I'll take a look at that order now.`;
  }
}

export async function runVerificationTurn(params: {
  sessionId: string;
  customerId: string;
  message: string;
  phase: VerificationPhase;
  customerName: string;
  pendingOrderId: string | null;
  advancedTo?: VerificationPhase | null;
}): Promise<{ response: string; wrongPerson?: boolean }> {
  const { phase, customerName, pendingOrderId, sessionId, customerId, message, advancedTo } =
    params;

  if (phase === "identity" && isNegative(message)) {
    await persistAndEmitLog(
      sessionId,
      0,
      "identity_mismatch",
      { customerId, message },
      { status: "wrong_person" },
      "error"
    );
    return {
      response:
        "I'm sorry — this account is registered to a different name. I'll need to connect you with a human agent to verify your identity.",
      wrongPerson: true,
    };
  }

  if (phase === "order_select" && extractOrderId(message)) {
    const oid = extractOrderId(message)!;
    const order = await prisma.order.findUnique({ where: { id: oid } });
    if (!order || order.customerId !== customerId) {
      return {
        response: `I couldn't find order ${oid} on your account. Could you double-check the order number?`,
      };
    }
  }

  let productName: string | undefined;
  if (pendingOrderId) {
    const order = await prisma.order.findUnique({ where: { id: pendingOrderId } });
    productName = order?.productName;
  }

  const fallback = buildVerificationFallback(
    advancedTo ?? phase,
    { customerName, pendingOrderId },
    productName
  );

  // After a state transition, use the deterministic next-step prompt (don't re-ask on "yes").
  if (advancedTo) {
    return { response: fallback };
  }

  if (!hasLlmConfigured()) {
    return { response: fallback };
  }

  try {
    const model = createConversationalModel();
    const system = new SystemMessage(
      `You are Alex, a support agent. Phase: ${phase}. Customer on file: ${customerName} (${customerId}).
Rules: 1-2 short sentences. One question only. Do NOT approve/deny refunds yet.
${phase === "identity" ? `Ask if you are speaking with ${customerName}.` : ""}
${phase === "order_select" ? "Ask which order number they want refunded." : ""}
${phase === "order_confirm" && pendingOrderId ? `Confirm order ${pendingOrderId}${productName ? ` (${productName})` : ""} is the one they want refunded.` : ""}`
    );
    const ai = await model.invoke([system, new HumanMessage(message)]);
    const text = typeof ai.content === "string" ? ai.content.trim() : "";
    return { response: text || fallback };
  } catch {
    return { response: fallback };
  }
}
