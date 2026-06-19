import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/db", () => ({
  prisma: {
    customer: { findUnique: vi.fn() },
    refundSession: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    order: { findUnique: vi.fn() },
  },
}));

import { prisma } from "@/lib/db";
import {
  resolveVerificationState,
  isAffirmative,
  isNegative,
} from "@/lib/agent/verification-flow";

const customer = {
  id: "CUST-001",
  fullName: "Alice Johnson",
  email: "alice@example.com",
  vipStatus: false,
  accountAgeMonths: 12,
  totalOrders: 2,
  fraudFlag: false,
  lifetimeSpend: 100,
  createdAt: new Date(),
};

const sessionBase = {
  id: "sess-1",
  customerId: "CUST-001",
  status: "active",
  decision: null,
  reason: null,
  identityVerified: false,
  confirmedOrderId: null,
  pendingOrderId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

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

describe("resolveVerificationState", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.customer.findUnique).mockResolvedValue(customer);
    vi.mocked(prisma.order.findUnique).mockResolvedValue(order);
    vi.mocked(prisma.refundSession.update).mockImplementation(async ({ data }) => ({
      ...sessionBase,
      ...data,
    }));
  });

  it("advances identity on yes", async () => {
    vi.mocked(prisma.refundSession.findUnique).mockResolvedValue(sessionBase);
    const result = await resolveVerificationState("sess-1", "CUST-001", "yes");
    expect(result.advancedTo).toBe("order_select");
    expect(result.identityVerified).toBe(true);
    expect(result.phase).toBe("order_select");
  });

  it("sets pending order on order id mention", async () => {
    vi.mocked(prisma.refundSession.findUnique).mockResolvedValue({
      ...sessionBase,
      identityVerified: true,
    });
    const result = await resolveVerificationState("sess-1", "CUST-001", "ORD-001 please");
    expect(result.advancedTo).toBe("order_confirm");
    expect(result.pendingOrderId).toBe("ORD-001");
  });

  it("confirms order on yes after pending", async () => {
    vi.mocked(prisma.refundSession.findUnique).mockResolvedValue({
      ...sessionBase,
      identityVerified: true,
      pendingOrderId: "ORD-001",
    });
    const result = await resolveVerificationState("sess-1", "CUST-001", "yes");
    expect(result.advancedTo).toBe("ready");
    expect(result.confirmedOrderId).toBe("ORD-001");
    expect(result.phase).toBe("ready");
  });

  it("rejects order not owned by customer", async () => {
    vi.mocked(prisma.refundSession.findUnique).mockResolvedValue({
      ...sessionBase,
      identityVerified: true,
    });
    vi.mocked(prisma.order.findUnique).mockResolvedValue({
      ...order,
      customerId: "CUST-002",
    });
    const result = await resolveVerificationState("sess-1", "CUST-001", "ORD-999");
    expect(result.pendingOrderId).toBeNull();
    expect(result.advancedTo).toBeNull();
  });

  it("isNegative detects wrong person", () => {
    expect(isNegative("no, wrong person")).toBe(true);
    expect(isAffirmative("no")).toBe(false);
  });
});
