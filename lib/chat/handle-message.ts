import { prisma } from "@/lib/db";
import { runRefundAgent, runFollowUp, runConversationalTurn } from "@/lib/agent/graph";
import { resolveIntent, shouldDeferDecision } from "@/lib/agent/intent";
import { resolveVerificationState, runVerificationTurn, shouldHandleVerificationTurn } from "@/lib/agent/verification-flow";
import { detectEscalation } from "@/lib/agent/escalation";
import { setAndEmitStatus, persistAndEmitMessage } from "@/lib/events/log-bus";

export interface ChatMessageResult {
  response: string;
  decision: string | null;
  rulesTriggered: string[];
  confidence: number;
  refund: unknown;
  status: string;
  escalated: boolean;
  followUp?: boolean;
  conversational?: boolean;
  intent?: string;
  verificationPhase?: string;
  confirmedOrderId?: string | null;
}

export async function handleChatMessage(params: {
  sessionId: string;
  customerId: string;
  orderId: string;
  message: string;
}): Promise<ChatMessageResult> {
  const { sessionId, customerId, orderId, message } = params;

  const session = await prisma.refundSession.findUnique({ where: { id: sessionId } });
  if (!session) {
    throw new Error("Session not found");
  }

  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order || order.customerId !== customerId) {
    throw new Error("Order not found for customer");
  }

  await prisma.chatMessage.create({
    data: { sessionId, role: "user", content: message },
  });

  if (session.decision) {
    const followUp = await runFollowUp({
      sessionId,
      orderId: session.confirmedOrderId ?? orderId,
      userMessage: message,
      decision: session.decision,
      reason: session.reason,
    });

    await prisma.chatMessage.create({
      data: { sessionId, role: "assistant", content: followUp.response },
    });

    const escalation = detectEscalation(message);
    if (escalation.escalate) {
      await setAndEmitStatus({
        sessionId,
        status: "requires_human",
        note: escalation.reason ?? undefined,
      });
      if (escalation.reason) {
        await persistAndEmitMessage({
          sessionId,
          role: "system",
          content: `Escalated to a human agent: ${escalation.reason}`,
        });
      }
    }

    return {
      response: followUp.response,
      decision: null,
      rulesTriggered: [],
      confidence: 0,
      refund: null,
      status: escalation.escalate ? "requires_human" : session.status,
      escalated: escalation.escalate,
      followUp: true,
    };
  }

  const priorAssistantCount = await prisma.chatMessage.count({
    where: { sessionId, role: "assistant" },
  });

  const verification = await resolveVerificationState(sessionId, customerId, message);

  if (!session.decision && shouldHandleVerificationTurn(verification)) {
    const turn = await runVerificationTurn({
      sessionId,
      customerId,
      message,
      phase: verification.phase,
      customerName: verification.customerName,
      pendingOrderId: verification.pendingOrderId,
      advancedTo: verification.advancedTo,
    });

    await prisma.chatMessage.create({
      data: { sessionId, role: "assistant", content: turn.response },
    });

    if (turn.wrongPerson) {
      await setAndEmitStatus({
        sessionId,
        status: "requires_human",
        note: "Customer identity could not be verified.",
      });
      await persistAndEmitMessage({
        sessionId,
        role: "system",
        content: "Escalated to a human agent: identity verification failed.",
      });
    }

    return {
      response: turn.response,
      decision: null,
      rulesTriggered: [],
      confidence: 0,
      refund: null,
      status: turn.wrongPerson ? "requires_human" : session.status,
      escalated: turn.wrongPerson ?? false,
      conversational: true,
      verificationPhase: verification.phase,
      confirmedOrderId: verification.confirmedOrderId,
    };
  }

  const effectiveOrderId = verification.confirmedOrderId ?? orderId;
  const effectiveOrder = await prisma.order.findUnique({ where: { id: effectiveOrderId } });
  if (!effectiveOrder || effectiveOrder.customerId !== customerId) {
    throw new Error("Order not found for customer");
  }

  const intent = await resolveIntent(message, {
    customerId,
    orderId: effectiveOrderId,
    priorAssistantCount,
  });

  if (shouldDeferDecision(intent)) {
    const conversational = await runConversationalTurn({
      sessionId,
      customerId,
      orderId: effectiveOrderId,
      userMessage: message,
      intent: intent as "greeting" | "clarify",
    });

    await prisma.chatMessage.create({
      data: { sessionId, role: "assistant", content: conversational.response },
    });

    const escalation = detectEscalation(message);
    if (escalation.escalate) {
      await setAndEmitStatus({
        sessionId,
        status: "requires_human",
        note: escalation.reason ?? undefined,
      });
      if (escalation.reason) {
        await persistAndEmitMessage({
          sessionId,
          role: "system",
          content: `Escalated to a human agent: ${escalation.reason}`,
        });
      }
    }

    return {
      response: conversational.response,
      decision: null,
      rulesTriggered: [],
      confidence: 0,
      refund: null,
      status: escalation.escalate ? "requires_human" : session.status,
      escalated: escalation.escalate,
      conversational: true,
      intent,
      confirmedOrderId: verification.confirmedOrderId,
    };
  }

  const result = await runRefundAgent({
    sessionId,
    customerId,
    orderId: effectiveOrderId,
    userMessage: message,
  });

  const decision = result.decision?.decision ?? "denied";
  const response = result.response ?? "Unable to process your request.";

  await prisma.chatMessage.create({
    data: { sessionId, role: "assistant", content: response },
  });

  await prisma.refundSession.update({
    where: { id: sessionId },
    data: { decision, reason: result.decision?.reason },
  });

  const escalation = detectEscalation(message, result.policyResult);
  const loopEscalation = result.requiresHumanEscalation === true;
  const shouldEscalate = escalation.escalate || loopEscalation;
  const escalationNote = loopEscalation
    ? "Conversation exceeded message budget — escalating to human."
    : escalation.reason ?? undefined;
  const status = shouldEscalate ? "requires_human" : "completed";
  await setAndEmitStatus({ sessionId, status, note: escalationNote });
  if (shouldEscalate && escalationNote) {
    await persistAndEmitMessage({
      sessionId,
      role: "system",
      content: `Escalated to a human agent: ${escalationNote}`,
    });
  }

  return {
    response,
    decision,
    rulesTriggered: result.decision?.rulesTriggered ?? [],
    confidence: result.decision?.confidence ?? 0,
    refund: result.refund ?? null,
    status,
    escalated: shouldEscalate,
    confirmedOrderId: verification.confirmedOrderId,
  };
}
