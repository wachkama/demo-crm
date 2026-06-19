import { describe, it, expect } from "vitest";
import { evaluateRefundPolicy } from "@/lib/policy/engine";
import type { PolicyEvaluationInput } from "@/lib/types";

const baseDate = new Date("2026-06-16");

function makeInput(overrides: Partial<PolicyEvaluationInput> = {}): PolicyEvaluationInput {
  return {
    customerId: "CUST-001",
    orderId: "ORD-001",
    requestDate: baseDate,
    customer: { vipStatus: false, fraudFlag: false },
    order: {
      category: "clothing",
      orderValue: 89.99,
      deliveredDate: new Date("2026-06-06"),
      damaged: false,
      opened: false,
      digitalProduct: false,
      isSubscription: false,
      orderDate: new Date("2026-06-01"),
    },
    recentRefundCount: 0,
    ...overrides,
  };
}

describe("evaluateRefundPolicy", () => {
  it("Scenario A: approves valid refund within 45 days", () => {
    const result = evaluateRefundPolicy(makeInput());
    expect(result.decision).toBe("approved");
  });

  it("denies refund after 45-day window", () => {
    const result = evaluateRefundPolicy(
      makeInput({
        order: {
          ...makeInput().order,
          deliveredDate: new Date("2026-04-30"),
        },
      })
    );
    expect(result.decision).toBe("denied");
    expect(result.rulesTriggered).toContain("Rule 1");
  });

  it("Scenario B: denies refund after 60 days", () => {
    const result = evaluateRefundPolicy(
      makeInput({
        order: {
          ...makeInput().order,
          deliveredDate: new Date("2026-04-17"),
        },
      })
    );
    expect(result.decision).toBe("denied");
    expect(result.rulesTriggered).toContain("Rule 1");
  });

  it("Scenario C: denies opened electronics", () => {
    const result = evaluateRefundPolicy(
      makeInput({
        order: {
          ...makeInput().order,
          category: "electronics",
          opened: true,
          damaged: false,
        },
      })
    );
    expect(result.decision).toBe("denied");
    expect(result.rulesTriggered).toContain("Rule 3");
  });

  it("Scenario D: approves opened damaged electronics", () => {
    const result = evaluateRefundPolicy(
      makeInput({
        order: {
          ...makeInput().order,
          category: "electronics",
          opened: true,
          damaged: true,
        },
      })
    );
    expect(result.decision).toBe("approved");
    expect(result.rulesTriggered).toContain("Rule 4");
  });

  it("Scenario E: denies fraud flagged accounts", () => {
    const result = evaluateRefundPolicy(
      makeInput({
        customer: { vipStatus: false, fraudFlag: true },
      })
    );
    expect(result.decision).toBe("denied");
    expect(result.rulesTriggered).toContain("Rule 6");
  });

  it("Scenario F: VIP gets manual review on borderline denial", () => {
    const result = evaluateRefundPolicy(
      makeInput({
        customer: { vipStatus: true, fraudFlag: false },
        order: {
          ...makeInput().order,
          category: "electronics",
          deliveredDate: new Date("2026-05-14"),
          opened: true,
          damaged: false,
        },
      })
    );
    expect(result.decision).toBe("manual_review");
    expect(result.rulesTriggered).toContain("Rule 5");
  });

  it("denies digital products (Rule 2)", () => {
    const result = evaluateRefundPolicy(
      makeInput({
        order: { ...makeInput().order, digitalProduct: true },
      })
    );
    expect(result.decision).toBe("denied");
    expect(result.rulesTriggered).toContain("Rule 2");
  });

  it("requires manual review for >5 refunds in 6 months (Rule 7)", () => {
    const result = evaluateRefundPolicy(makeInput({ recentRefundCount: 6 }));
    expect(result.decision).toBe("manual_review");
    expect(result.rulesTriggered).toContain("Rule 7");
  });

  it("denies subscription refunds after 7 days (Rule 8)", () => {
    const result = evaluateRefundPolicy(
      makeInput({
        order: {
          ...makeInput().order,
          isSubscription: true,
          orderDate: new Date("2026-06-01"),
          deliveredDate: new Date("2026-06-01"),
        },
      })
    );
    expect(result.decision).toBe("denied");
    expect(result.rulesTriggered).toContain("Rule 8");
  });

  it("requires manager approval for refunds over $1000 (Rule 9)", () => {
    const result = evaluateRefundPolicy(
      makeInput({
        order: { ...makeInput().order, orderValue: 1500 },
      })
    );
    expect(result.decision).toBe("manual_review");
    expect(result.rulesTriggered).toContain("Rule 9");
  });

  it("denies final sale unless defective (Rule 11)", () => {
    const result = evaluateRefundPolicy(
      makeInput({
        order: { ...makeInput().order, finalSale: true, damaged: false },
      })
    );
    expect(result.decision).toBe("denied");
    expect(result.rulesTriggered).toContain("Rule 11");
  });

  it("manual_review for final sale + defective (Rule 11 + Rule 4)", () => {
    const result = evaluateRefundPolicy(
      makeInput({
        order: { ...makeInput().order, finalSale: true, damaged: true },
      })
    );
    expect(result.decision).toBe("manual_review");
    expect(result.rulesTriggered).toContain("Rule 11");
  });

  it("requires fee confirmation for unopened electronics", () => {
    const result = evaluateRefundPolicy(
      makeInput({
        order: {
          ...makeInput().order,
          category: "electronics",
          orderValue: 800,
          opened: false,
          damaged: false,
        },
      })
    );
    expect(result.decision).toBe("approved");
    expect(result.requiresFeeConfirmation).toBe(true);
    expect(result.restockingFeePercent).toBe(15);
  });
});
