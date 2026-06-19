import { describe, it, expect } from "vitest";
import { getVerificationPhase, isAffirmative } from "@/lib/agent/verification-flow";

describe("verification flow", () => {
  const base = {
    sessionId: "s1",
    customerId: "CUST-001",
    customerName: "Alice Johnson",
    message: "",
  };

  it("starts with identity confirmation", () => {
    expect(
      getVerificationPhase({
        ...base,
        identityVerified: false,
        confirmedOrderId: null,
        pendingOrderId: null,
      })
    ).toBe("identity");
  });

  it("asks for order after identity verified", () => {
    expect(
      getVerificationPhase({
        ...base,
        identityVerified: true,
        confirmedOrderId: null,
        pendingOrderId: null,
      })
    ).toBe("order_select");
  });

  it("confirms order when pending", () => {
    expect(
      getVerificationPhase({
        ...base,
        identityVerified: true,
        confirmedOrderId: null,
        pendingOrderId: "ORD-001",
      })
    ).toBe("order_confirm");
  });

  it("is ready when order confirmed", () => {
    expect(
      getVerificationPhase({
        ...base,
        identityVerified: true,
        confirmedOrderId: "ORD-001",
        pendingOrderId: null,
      })
    ).toBe("ready");
  });

  it("recognizes affirmative identity replies", () => {
    expect(isAffirmative("yes")).toBe(true);
    expect(isAffirmative("Yeah, that's me")).toBe(true);
    expect(isAffirmative("hi yes")).toBe(true);
    expect(isAffirmative("maybe")).toBe(false);
  });

  it("shouldHandleVerificationTurn swallows state transitions including ready", async () => {
    const { shouldHandleVerificationTurn } = await import("@/lib/agent/verification-flow");
    expect(
      shouldHandleVerificationTurn({ phase: "order_select", advancedTo: "order_select" })
    ).toBe(true);
    expect(
      shouldHandleVerificationTurn({ phase: "order_confirm", advancedTo: "order_confirm" })
    ).toBe(true);
    expect(shouldHandleVerificationTurn({ phase: "ready", advancedTo: "ready" })).toBe(true);
    expect(shouldHandleVerificationTurn({ phase: "ready", advancedTo: null })).toBe(false);
    expect(
      shouldHandleVerificationTurn({ phase: "order_select", advancedTo: null })
    ).toBe(true);
  });
});
