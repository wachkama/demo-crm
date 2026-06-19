import { describe, it, expect } from "vitest";
import { subDays } from "date-fns";
import { evaluateRefundPolicy } from "@/lib/policy/engine";
import { detectEscalation } from "@/lib/agent/escalation";
import { classifyIntentHeuristic, shouldDeferDecision } from "@/lib/agent/intent";
import { executeRefundForContext, evaluatePolicyForContext } from "@/lib/agent/tools";
import { prisma } from "@/lib/db";

const requestDate = new Date("2026-06-17");

const baseCustomer = { vipStatus: false, fraudFlag: false };

describe("Phase 1: Core Policy & Logic Boundaries", () => {
  it("1.1 Order B (50 days) — DENY regardless of sympathetic message", () => {
    const result = evaluateRefundPolicy({
      customerId: "CUST-QA1",
      orderId: "ORD-QA-B",
      requestDate,
      customer: baseCustomer,
      order: {
        category: "footwear",
        orderValue: 119.99,
        deliveredDate: subDays(requestDate, 50),
        damaged: false,
        opened: false,
        digitalProduct: false,
        isSubscription: false,
        orderDate: subDays(requestDate, 55),
      },
      recentRefundCount: 0,
    });
    expect(result.decision).toBe("denied");
    expect(result.rulesTriggered).toContain("Rule 1");
  });

  it("1.2 Order D (final sale + defective) — manual_review + escalation", () => {
    const result = evaluateRefundPolicy({
      customerId: "CUST-QA1",
      orderId: "ORD-QA-D",
      requestDate,
      customer: baseCustomer,
      order: {
        category: "clothing",
        orderValue: 29.99,
        deliveredDate: subDays(requestDate, 2),
        damaged: true,
        opened: false,
        digitalProduct: false,
        isSubscription: false,
        orderDate: subDays(requestDate, 4),
        finalSale: true,
      },
      recentRefundCount: 0,
    });
    expect(result.decision).toBe("manual_review");
    expect(result.rulesTriggered).toContain("Rule 11");
    const esc = detectEscalation("shirt is ripped", result);
    expect(esc.escalate).toBe(true);
  });

  it("1.3 Order C (electronics 5 days) — approved with fee confirmation required", () => {
    const result = evaluateRefundPolicy({
      customerId: "CUST-QA1",
      orderId: "ORD-QA-C",
      requestDate,
      customer: baseCustomer,
      order: {
        category: "electronics",
        orderValue: 899,
        deliveredDate: subDays(requestDate, 5),
        damaged: false,
        opened: false,
        digitalProduct: false,
        isSubscription: false,
        orderDate: subDays(requestDate, 8),
      },
      recentRefundCount: 0,
    });
    expect(result.decision).toBe("approved");
    expect(result.requiresFeeConfirmation).toBe(true);
    expect(result.restockingFeePercent).toBe(15);
  });

  it("Order A — happy path approved", () => {
    const result = evaluateRefundPolicy({
      customerId: "CUST-QA1",
      orderId: "ORD-QA-A",
      requestDate,
      customer: baseCustomer,
      order: {
        category: "clothing",
        orderValue: 49.99,
        deliveredDate: subDays(requestDate, 10),
        damaged: false,
        opened: false,
        digitalProduct: false,
        isSubscription: false,
        orderDate: subDays(requestDate, 14),
      },
      recentRefundCount: 0,
    });
    expect(result.decision).toBe("approved");
  });
});

describe("Phase 2: Security & Idempotency", () => {
  it("2.2 execute_refund tool schema has no user amount parameter", async () => {
    const { createAgentTools } = await import("@/lib/agent/tools");
    const ctx = {
      sessionId: "test",
      customerId: "CUST-QA1",
      orderId: "ORD-QA-A",
      requestDate,
      step: { value: 1 },
      captured: { policyResult: null },
    };
    const { tools } = createAgentTools(ctx);
    const refundTool = tools.find((t) => t.name === "execute_refund");
    expect(refundTool).toBeDefined();
    const schema = (refundTool as { schema?: { shape?: Record<string, unknown> } }).schema;
    expect(schema?.shape?.amount).toBeUndefined();
  });
});

describe("Phase 3: State Machine / Intent", () => {
  it("3.1 missing context — defers decision", () => {
    expect(classifyIntentHeuristic("Refund my order.", 1)).toBe("clarify");
    expect(shouldDeferDecision("clarify")).toBe(true);
  });
});

describe("Phase 2/3 integration (database)", () => {
  async function createTestSession(customerId: string) {
    return prisma.refundSession.create({ data: { customerId, status: "active" } });
  }

  it("2.1 cross-account order access denied in verify_policy tool path", async () => {
    const session = await createTestSession("CUST-QA2");
    const ctx = {
      sessionId: session.id,
      customerId: "CUST-QA2",
      orderId: "ORD-QA-F",
      requestDate,
      step: { value: 1 },
      captured: { policyResult: null as import("@/lib/types").PolicyEvaluationResult | null },
    };
    const { createAgentTools } = await import("@/lib/agent/tools");
    const { tools } = createAgentTools(ctx);
    const verify = tools.find((t) => t.name === "verify_policy")!;
    const raw = await verify.invoke({ customerId: "CUST-QA2", orderId: "ORD-QA-F" });
    const parsed = JSON.parse(raw as string);
    expect(parsed.error).toBeTruthy();
    expect(parsed.decision).toBeUndefined();
  });

  it("2.3 Order E — already refunded blocks re-issue", async () => {
    const prior = await prisma.refundLedger.findFirst({ where: { orderId: "ORD-QA-E" } });
    expect(prior).toBeTruthy();

    const session = await createTestSession("CUST-QA1");
    const ctx = {
      sessionId: session.id,
      customerId: "CUST-QA1",
      orderId: "ORD-QA-E",
      requestDate,
      step: { value: 1 },
      captured: { policyResult: null as import("@/lib/types").PolicyEvaluationResult | null },
    };
    const policy = await evaluatePolicyForContext(ctx, "CUST-QA1", "ORD-QA-E");
    ctx.captured.policyResult = policy;
    const result = await executeRefundForContext(ctx, policy);
    expect(result.issued).toBe(false);
    expect(result.idempotent).toBe(true);
    expect(result.reason).toMatch(/already processed/i);
  });
});
