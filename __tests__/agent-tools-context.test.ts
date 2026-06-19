import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/db", () => ({
  prisma: {
    customer: { findUnique: vi.fn() },
    order: { findUnique: vi.fn(), findFirst: vi.fn() },
    refundHistory: { count: vi.fn() },
    refundLedger: { findFirst: vi.fn() },
  },
}));

vi.mock("@/lib/events/log-bus", () => ({
  persistAndEmitLog: vi.fn().mockResolvedValue({}),
}));

vi.mock("@/lib/ledger/refund-ledger", () => ({
  appendRefund: vi.fn(),
}));

import { prisma } from "@/lib/db";
import { appendRefund } from "@/lib/ledger/refund-ledger";
import {
  evaluatePolicyForContext,
  executeRefundForContext,
  createAgentTools,
  type AgentRunContext,
} from "@/lib/agent/tools";

const requestDate = new Date("2026-06-17");

function makeCtx(overrides: Partial<AgentRunContext> = {}): AgentRunContext {
  return {
    sessionId: "sess-1",
    customerId: "CUST-001",
    orderId: "ORD-001",
    requestDate,
    step: { value: 1 },
    captured: { policyResult: null },
    ...overrides,
  };
}

const customer = {
  id: "CUST-001",
  fullName: "Alice",
  email: "a@t.com",
  vipStatus: false,
  accountAgeMonths: 12,
  totalOrders: 3,
  fraudFlag: false,
  lifetimeSpend: 500,
  createdAt: new Date(),
};

const order = {
  id: "ORD-001",
  customerId: "CUST-001",
  productName: "Tee",
  category: "clothing",
  orderDate: new Date("2026-06-01"),
  orderValue: 49.99,
  deliveredDate: new Date("2026-06-10"),
  damaged: false,
  opened: false,
  digitalProduct: false,
  isSubscription: false,
  finalSale: false,
};

describe("agent tools context", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.customer.findUnique).mockResolvedValue(customer);
    vi.mocked(prisma.order.findUnique).mockResolvedValue(order);
    vi.mocked(prisma.refundHistory.count).mockResolvedValue(0);
    vi.mocked(prisma.refundLedger.findFirst).mockResolvedValue(null);
  });

  it("evaluatePolicyForContext returns approved for valid order", async () => {
    const result = await evaluatePolicyForContext(makeCtx(), "CUST-001", "ORD-001");
    expect(result.decision).toBe("approved");
  });

  it("executeRefundForContext rejects non-approved decisions", async () => {
    const result = await executeRefundForContext(makeCtx(), {
      decision: "denied",
      rulesTriggered: ["Rule 1"],
      reasons: ["Late"],
    });
    expect(result.issued).toBe(false);
    expect(result.reason).toMatch(/not authorized/i);
    expect(appendRefund).not.toHaveBeenCalled();
  });

  it("executeRefundForContext blocks duplicate order refunds", async () => {
    vi.mocked(prisma.refundLedger.findFirst).mockResolvedValue({
      id: 9,
      sessionId: "old",
      customerId: "CUST-001",
      orderId: "ORD-001",
      amount: 49.99,
      decision: "approved",
      rulesTriggered: "[]",
      idempotencyKey: "old:ORD-001",
      prevHash: "GENESIS",
      hash: "h",
      createdAt: new Date(),
    });

    const result = await executeRefundForContext(makeCtx(), {
      decision: "approved",
      rulesTriggered: [],
      reasons: [],
    });
    expect(result.issued).toBe(false);
    expect(result.idempotent).toBe(true);
  });

  it("executeRefundForContext issues refund when approved", async () => {
    vi.mocked(appendRefund).mockResolvedValue({
      entry: {
        id: 1,
        sessionId: "sess-1",
        customerId: "CUST-001",
        orderId: "ORD-001",
        amount: 49.99,
        decision: "approved",
        rulesTriggered: "[]",
        idempotencyKey: "sess-1:ORD-001",
        prevHash: "GENESIS",
        hash: "abc123",
        createdAt: new Date(),
      },
      created: true,
    });

    const result = await executeRefundForContext(makeCtx(), {
      decision: "approved",
      rulesTriggered: [],
      reasons: [],
    });
    expect(result.issued).toBe(true);
    expect(result.amount).toBe(49.99);
  });

  it("verify_policy tool blocks cross-customer order", async () => {
    vi.mocked(prisma.order.findUnique).mockResolvedValue({
      ...order,
      customerId: "CUST-002",
    });
    const { tools } = createAgentTools(makeCtx({ customerId: "CUST-001" }));
    const verify = tools.find((t) => t.name === "verify_policy")!;
    const raw = await verify.invoke({ customerId: "CUST-001", orderId: "ORD-001" });
    const parsed = JSON.parse(raw as string);
    expect(parsed.error).toMatch(/not found/i);
  });

  it("execute_refund tool requires fee confirmation", async () => {
    const ctx = makeCtx({
      captured: {
        policyResult: {
          decision: "approved",
          rulesTriggered: ["Rule 3"],
          reasons: [],
          requiresFeeConfirmation: true,
          restockingFeePercent: 15,
        },
      },
    });
    const { tools } = createAgentTools(ctx);
    const refund = tools.find((t) => t.name === "execute_refund")!;
    const raw = await refund.invoke({ orderId: "ORD-001" });
    const parsed = JSON.parse(raw as string);
    expect(parsed.issued).toBe(false);
    expect(parsed.error).toMatch(/Restocking fee/i);
  });

  it("get_order_details denies cross-customer access", async () => {
    vi.mocked(prisma.order.findUnique).mockResolvedValue({
      ...order,
      customerId: "CUST-999",
    });
    const { tools } = createAgentTools(makeCtx());
    const getOrder = tools.find((t) => t.name === "get_order_details")!;
    const raw = await getOrder.invoke({ orderId: "ORD-001" });
    const parsed = JSON.parse(raw as string);
    expect(parsed.error).toMatch(/not found/i);
  });
});
