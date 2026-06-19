import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/db", () => ({
  prisma: {
    agentLog: { create: vi.fn() },
  },
}));

vi.mock("@/lib/events/log-bus", () => ({
  persistAndEmitLog: vi.fn().mockResolvedValue({}),
  logEventBus: { emitLog: vi.fn() },
}));

vi.mock("@/lib/policy/document", () => ({
  loadPolicyMarkdown: vi.fn().mockResolvedValue("# Refund Policy\n\nRule 1 content"),
}));

import { persistAndEmitLog } from "@/lib/events/log-bus";
import { loadRefundPolicy, createDecision, managerReview } from "@/lib/tools";

describe("deterministic pipeline tools (extended)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loadRefundPolicy reads shared policy document", async () => {
    const text = await loadRefundPolicy("sess-1", 4);
    expect(text).toContain("Refund Policy");
    expect(persistAndEmitLog).toHaveBeenCalledWith(
      "sess-1",
      4,
      "loadRefundPolicy",
      {},
      expect.objectContaining({ loaded: true })
    );
  });

  it("createDecision packages policy result with confidence", async () => {
    const result = await createDecision(
      "sess-1",
      { decision: "approved", rulesTriggered: ["Rule 1"], reasons: ["Valid"] },
      6
    );
    expect(result.decision).toBe("approved");
    expect(result.confidence).toBe(0.95);
    expect(persistAndEmitLog).toHaveBeenCalledWith(
      "sess-1",
      6,
      "createDecision",
      expect.any(Object),
      expect.objectContaining({ decision: "approved" })
    );
  });

  it("managerReview queues manual review cases", async () => {
    const result = await managerReview(
      "sess-1",
      "CUST-001",
      "ORD-001",
      { rulesTriggered: ["Rule 9"], reasons: ["High value"] },
      7
    );
    expect(result.status).toBe("queued");
    expect(result.estimatedReviewHours).toBe(24);
    expect(persistAndEmitLog).toHaveBeenCalledWith(
      "sess-1",
      7,
      "managerReview",
      expect.any(Object),
      expect.objectContaining({ status: "queued" })
    );
  });
});
