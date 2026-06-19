import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/db", () => ({
  prisma: {
    customer: {
      findUnique: vi.fn(),
    },
    order: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
    refundHistory: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
    agentLog: {
      create: vi.fn(),
    },
  },
}));

vi.mock("@/lib/events/log-bus", () => ({
  persistAndEmitLog: vi.fn().mockResolvedValue({}),
  logEventBus: { emitLog: vi.fn() },
}));

import { prisma } from "@/lib/db";
import { persistAndEmitLog } from "@/lib/events/log-bus";
import {
  getCustomerProfile,
  getCustomerOrders,
  getRefundHistory,
  evaluatePolicyTool,
} from "@/lib/tools";

describe("agent tools", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("getCustomerProfile returns customer data and logs", async () => {
    vi.mocked(prisma.customer.findUnique).mockResolvedValue({
      id: "CUST-001",
      fullName: "Alice",
      email: "alice@test.com",
      vipStatus: false,
      accountAgeMonths: 12,
      totalOrders: 5,
      fraudFlag: false,
      lifetimeSpend: 1000,
      createdAt: new Date(),
    });

    const result = await getCustomerProfile("CUST-001", "session-1");
    expect(result.fullName).toBe("Alice");
    expect(persistAndEmitLog).toHaveBeenCalledWith(
      "session-1",
      1,
      "getCustomerProfile",
      { customerId: "CUST-001" },
      expect.objectContaining({ id: "CUST-001" })
    );
  });

  it("getCustomerProfile throws when customer not found", async () => {
    vi.mocked(prisma.customer.findUnique).mockResolvedValue(null);
    await expect(getCustomerProfile("INVALID", "session-1")).rejects.toThrow(
      "Customer INVALID not found"
    );
  });

  it("getCustomerOrders returns order list", async () => {
    vi.mocked(prisma.order.findMany).mockResolvedValue([
      {
        id: "ORD-001",
        customerId: "CUST-001",
        productName: "Hoodie",
        category: "clothing",
        orderDate: new Date(),
        orderValue: 50,
        deliveredDate: new Date(),
        damaged: false,
        opened: false,
        digitalProduct: false,
        isSubscription: false,
        finalSale: false,
      },
    ]);

    const orders = await getCustomerOrders("CUST-001", "session-1");
    expect(orders).toHaveLength(1);
    expect(orders[0].productName).toBe("Hoodie");
  });

  it("getRefundHistory returns history", async () => {
    vi.mocked(prisma.refundHistory.findMany).mockResolvedValue([
      {
        id: "ref-1",
        customerId: "CUST-001",
        approved: true,
        reason: "test",
        date: new Date(),
        amount: 50,
      },
    ]);

    const history = await getRefundHistory("CUST-001", "session-1");
    expect(history).toHaveLength(1);
    expect(history[0].approved).toBe(true);
  });

  it("evaluatePolicyTool runs policy engine", async () => {
    vi.mocked(prisma.customer.findUnique).mockResolvedValue({
      id: "CUST-001",
      fullName: "Alice",
      email: "a@t.com",
      vipStatus: false,
      accountAgeMonths: 12,
      totalOrders: 5,
      fraudFlag: false,
      lifetimeSpend: 1000,
      createdAt: new Date(),
    });
    vi.mocked(prisma.order.findUnique).mockResolvedValue({
      id: "ORD-001",
      customerId: "CUST-001",
      productName: "Hoodie",
      category: "clothing",
      orderDate: new Date("2026-06-01"),
      orderValue: 50,
      deliveredDate: new Date("2026-06-10"),
      damaged: false,
      opened: false,
      digitalProduct: false,
      isSubscription: false,
      finalSale: false,
    });
    vi.mocked(prisma.refundHistory.count).mockResolvedValue(0);

    const result = await evaluatePolicyTool(
      "session-1",
      "CUST-001",
      "ORD-001",
      new Date("2026-06-16")
    );
    expect(result.decision).toBe("approved");
  }, 15000);
});
