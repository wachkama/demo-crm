import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/db", () => ({
  prisma: {
    refundLedger: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      findMany: vi.fn(),
    },
  },
}));

import { prisma } from "@/lib/db";
import {
  appendRefund,
  idempotencyKeyFor,
  verifyLedgerChain,
} from "@/lib/ledger/refund-ledger";

const baseInput = {
  sessionId: "sess-1",
  customerId: "CUST-001",
  orderId: "ORD-001",
  amount: 49.99,
  decision: "approved",
  rulesTriggered: ["Rule 1"],
};

describe("refund ledger", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("builds deterministic idempotency keys", () => {
    expect(idempotencyKeyFor("sess-1", "ORD-001")).toBe("sess-1:ORD-001");
  });

  it("returns existing entry on duplicate idempotency key", async () => {
    const existing = {
      id: 1,
      ...baseInput,
      rulesTriggered: JSON.stringify(baseInput.rulesTriggered),
      idempotencyKey: "sess-1:ORD-001",
      prevHash: "GENESIS",
      hash: "abc",
      createdAt: new Date(),
    };
    vi.mocked(prisma.refundLedger.findUnique).mockResolvedValue(existing);

    const { entry, created } = await appendRefund(baseInput);
    expect(created).toBe(false);
    expect(entry.id).toBe(1);
    expect(prisma.refundLedger.create).not.toHaveBeenCalled();
  });

  it("appends new ledger row with hash chain", async () => {
    vi.mocked(prisma.refundLedger.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.refundLedger.findFirst).mockResolvedValue(null);
    vi.mocked(prisma.refundLedger.create).mockResolvedValue({
      id: 2,
      ...baseInput,
      rulesTriggered: JSON.stringify(baseInput.rulesTriggered),
      idempotencyKey: "sess-1:ORD-001",
      prevHash: "GENESIS",
      hash: "hash2",
      createdAt: new Date(),
    });

    const { created, entry } = await appendRefund(baseInput);
    expect(created).toBe(true);
    expect(entry.prevHash).toBe("GENESIS");
    expect(entry.hash).toBeTruthy();
  });

  it("verifyLedgerChain on empty ledger is valid", async () => {
    vi.mocked(prisma.refundLedger.findMany).mockResolvedValue([]);
    const result = await verifyLedgerChain();
    expect(result.valid).toBe(true);
    expect(result.count).toBe(0);
  });
});
