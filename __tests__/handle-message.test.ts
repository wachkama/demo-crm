import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/db", () => ({
  prisma: {
    refundSession: { findUnique: vi.fn(), update: vi.fn() },
    order: { findUnique: vi.fn() },
    chatMessage: {
      create: vi.fn(),
      count: vi.fn(),
    },
  },
}));

vi.mock("@/lib/agent/graph", () => ({
  runRefundAgent: vi.fn(),
  runFollowUp: vi.fn(),
  runConversationalTurn: vi.fn(),
}));

vi.mock("@/lib/agent/intent", () => ({
  resolveIntent: vi.fn(),
  shouldDeferDecision: vi.fn(),
}));

vi.mock("@/lib/agent/verification-flow", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/agent/verification-flow")>();
  return {
    ...actual,
    resolveVerificationState: vi.fn(),
    runVerificationTurn: vi.fn(),
  };
});

vi.mock("@/lib/agent/escalation", () => ({
  detectEscalation: vi.fn().mockReturnValue({ escalate: false, reason: null }),
}));

vi.mock("@/lib/events/log-bus", () => ({
  setAndEmitStatus: vi.fn(),
  persistAndEmitMessage: vi.fn(),
}));

import { prisma } from "@/lib/db";
import { runRefundAgent, runFollowUp, runConversationalTurn } from "@/lib/agent/graph";
import { resolveIntent, shouldDeferDecision } from "@/lib/agent/intent";
import {
  resolveVerificationState,
  runVerificationTurn,
} from "@/lib/agent/verification-flow";
import { handleChatMessage } from "@/lib/chat/handle-message";

const order = {
  id: "ORD-001",
  customerId: "CUST-001",
  productName: "Tee",
  category: "clothing",
  orderDate: new Date(),
  orderValue: 50,
  deliveredDate: new Date(),
  damaged: false,
  opened: false,
  digitalProduct: false,
  isSubscription: false,
  finalSale: false,
};

describe("handleChatMessage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.order.findUnique).mockResolvedValue(order);
    vi.mocked(prisma.chatMessage.create).mockResolvedValue({
      id: "msg-1",
      sessionId: "sess-1",
      role: "user",
      content: "hi",
      createdAt: new Date(),
    });
    vi.mocked(prisma.chatMessage.count).mockResolvedValue(0);
  });

  it("throws when session not found", async () => {
    vi.mocked(prisma.refundSession.findUnique).mockResolvedValue(null);
    await expect(
      handleChatMessage({
        sessionId: "missing",
        customerId: "CUST-001",
        orderId: "ORD-001",
        message: "hi",
      })
    ).rejects.toThrow(/Session not found/);
  });

  it("throws when order not owned by customer", async () => {
    vi.mocked(prisma.refundSession.findUnique).mockResolvedValue({
      id: "sess-1",
      customerId: "CUST-001",
      status: "active",
      decision: null,
      reason: null,
      identityVerified: true,
      confirmedOrderId: "ORD-001",
      pendingOrderId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    vi.mocked(prisma.order.findUnique).mockResolvedValue({
      ...order,
      customerId: "CUST-002",
    });
    await expect(
      handleChatMessage({
        sessionId: "sess-1",
        customerId: "CUST-001",
        orderId: "ORD-001",
        message: "refund",
      })
    ).rejects.toThrow(/Order not found/);
  });

  it("runs follow-up when session already has decision", async () => {
    vi.mocked(prisma.refundSession.findUnique).mockResolvedValue({
      id: "sess-1",
      customerId: "CUST-001",
      status: "completed",
      decision: "approved",
      reason: "ok",
      identityVerified: true,
      confirmedOrderId: "ORD-001",
      pendingOrderId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    vi.mocked(runFollowUp).mockResolvedValue({ response: "Your refund is processing." });

    const result = await handleChatMessage({
      sessionId: "sess-1",
      customerId: "CUST-001",
      orderId: "ORD-001",
      message: "when will I get it?",
    });

    expect(result.followUp).toBe(true);
    expect(result.response).toContain("processing");
    expect(runRefundAgent).not.toHaveBeenCalled();
  });

  it("swallows verification transition without running agent", async () => {
    vi.mocked(prisma.refundSession.findUnique).mockResolvedValue({
      id: "sess-1",
      customerId: "CUST-001",
      status: "active",
      decision: null,
      reason: null,
      identityVerified: true,
      confirmedOrderId: "ORD-001",
      pendingOrderId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    vi.mocked(resolveVerificationState).mockResolvedValue({
      phase: "ready",
      identityVerified: true,
      confirmedOrderId: "ORD-001",
      pendingOrderId: null,
      customerName: "Alice",
      advancedTo: "ready",
    });
    vi.mocked(runVerificationTurn).mockResolvedValue({
      response: "What's the issue with your purchase?",
    });

    const result = await handleChatMessage({
      sessionId: "sess-1",
      customerId: "CUST-001",
      orderId: "ORD-001",
      message: "yes",
    });

    expect(result.conversational).toBe(true);
    expect(result.decision).toBeNull();
    expect(runRefundAgent).not.toHaveBeenCalled();
    expect(runVerificationTurn).toHaveBeenCalled();
  });

  it("defers to conversational turn for clarify intent", async () => {
    vi.mocked(prisma.refundSession.findUnique).mockResolvedValue({
      id: "sess-1",
      customerId: "CUST-001",
      status: "active",
      decision: null,
      reason: null,
      identityVerified: true,
      confirmedOrderId: "ORD-001",
      pendingOrderId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    vi.mocked(resolveVerificationState).mockResolvedValue({
      phase: "ready",
      identityVerified: true,
      confirmedOrderId: "ORD-001",
      pendingOrderId: null,
      customerName: "Alice",
      advancedTo: null,
    });
    vi.mocked(resolveIntent).mockResolvedValue("clarify");
    vi.mocked(shouldDeferDecision).mockReturnValue(true);
    vi.mocked(runConversationalTurn).mockResolvedValue({
      response: "Which order would you like to discuss?",
    });

    const result = await handleChatMessage({
      sessionId: "sess-1",
      customerId: "CUST-001",
      orderId: "ORD-001",
      message: "refund my order",
    });

    expect(result.conversational).toBe(true);
    expect(result.intent).toBe("clarify");
    expect(runRefundAgent).not.toHaveBeenCalled();
  });

  it("runs refund agent for refund_request intent", async () => {
    vi.mocked(prisma.refundSession.findUnique).mockResolvedValue({
      id: "sess-1",
      customerId: "CUST-001",
      status: "active",
      decision: null,
      reason: null,
      identityVerified: true,
      confirmedOrderId: "ORD-001",
      pendingOrderId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    vi.mocked(resolveVerificationState).mockResolvedValue({
      phase: "ready",
      identityVerified: true,
      confirmedOrderId: "ORD-001",
      pendingOrderId: null,
      customerName: "Alice",
      advancedTo: null,
    });
    vi.mocked(resolveIntent).mockResolvedValue("refund_request");
    vi.mocked(shouldDeferDecision).mockReturnValue(false);
    vi.mocked(runRefundAgent).mockResolvedValue({
      response: "Your refund is approved.",
      decision: { decision: "approved", rulesTriggered: [], confidence: 0.9, reason: "ok" },
      refund: null,
      policyResult: { decision: "approved", rulesTriggered: [], reasons: [] },
    });
    vi.mocked(prisma.refundSession.update).mockResolvedValue({
      id: "sess-1",
      customerId: "CUST-001",
      status: "completed",
      decision: "approved",
      reason: "ok",
      identityVerified: true,
      confirmedOrderId: "ORD-001",
      pendingOrderId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await handleChatMessage({
      sessionId: "sess-1",
      customerId: "CUST-001",
      orderId: "ORD-001",
      message: "My shirt is damaged, I want a refund",
    });

    expect(result.decision).toBe("approved");
    expect(runRefundAgent).toHaveBeenCalled();
  });
});
