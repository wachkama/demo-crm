import { describe, it, expect } from "vitest";
import { computeRiskScore, computeScenarioBadge } from "@/lib/portal-scenarios";

describe("portal scenarios", () => {
  const baseOrder = {
    id: "ORD-001",
    productName: "Test Item",
    category: "clothing",
    orderValue: 99,
    deliveredDate: new Date("2026-06-10"),
    finalSale: false,
  };

  it("flags fraud customers", () => {
    const badge = computeScenarioBadge(
      { fraudFlag: true, vipStatus: false, approvedRefundCount: 0 },
      baseOrder
    );
    expect(badge.variant).toBe("fraud");
    expect(computeRiskScore({ fraudFlag: true, vipStatus: false, approvedRefundCount: 0 })).toBe(
      95
    );
  });

  it("marks expired delivery window", () => {
    const badge = computeScenarioBadge(
      { fraudFlag: false, vipStatus: false, approvedRefundCount: 0 },
      {
        ...baseOrder,
        deliveredDate: new Date("2026-03-01"),
      },
      new Date("2026-06-17")
    );
    expect(badge.variant).toBe("expired");
  });

  it("shows VIP badge before generic valid", () => {
    const badge = computeScenarioBadge(
      { fraudFlag: false, vipStatus: true, approvedRefundCount: 0 },
      baseOrder
    );
    expect(badge.label).toBe("VIP");
  });
});
