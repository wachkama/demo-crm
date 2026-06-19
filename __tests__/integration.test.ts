import { describe, it, expect } from "vitest";
import { evaluateRefundPolicy } from "@/lib/policy/engine";

describe("integration: demo scenarios", () => {
  const requestDate = new Date("2026-06-16");

  const scenarios = [
    {
      name: "A: Valid refund",
      input: {
        customerId: "CUST-001",
        orderId: "ORD-001",
        requestDate,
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
        recentRefundCount: 1,
      },
      expected: "approved",
    },
    {
      name: "B: 60-day late refund",
      input: {
        customerId: "CUST-002",
        orderId: "ORD-002",
        requestDate,
        customer: { vipStatus: false, fraudFlag: false },
        order: {
          category: "footwear",
          orderValue: 129.99,
          deliveredDate: new Date("2026-04-17"),
          damaged: false,
          opened: false,
          digitalProduct: false,
          isSubscription: false,
          orderDate: new Date("2026-04-02"),
        },
        recentRefundCount: 0,
      },
      expected: "denied",
    },
    {
      name: "E: Fraud flagged",
      input: {
        customerId: "CUST-005",
        orderId: "ORD-005",
        requestDate,
        customer: { vipStatus: false, fraudFlag: true },
        order: {
          category: "accessories",
          orderValue: 450,
          deliveredDate: new Date("2026-06-11"),
          damaged: false,
          opened: false,
          digitalProduct: false,
          isSubscription: false,
          orderDate: new Date("2026-06-06"),
        },
        recentRefundCount: 0,
      },
      expected: "denied",
    },
  ];

  scenarios.forEach(({ name, input, expected }) => {
    it(name, () => {
      const result = evaluateRefundPolicy(input);
      expect(result.decision).toBe(expected);
    });
  });
});
