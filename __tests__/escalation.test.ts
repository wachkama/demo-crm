import { describe, it, expect } from "vitest";
import { detectEscalation } from "@/lib/agent/escalation";
import type { PolicyEvaluationResult } from "@/lib/types";

describe("detectEscalation", () => {
  it("escalates on frustration / human request", () => {
    expect(detectEscalation("I want to speak to a manager").escalate).toBe(true);
    expect(detectEscalation("This is ridiculous, get me a human").escalate).toBe(true);
    expect(detectEscalation("I'm going to call my lawyer").escalate).toBe(true);
  });

  it("does not escalate neutral refund requests", () => {
    expect(detectEscalation("I'd like a refund for my order please").escalate).toBe(false);
  });

  it("escalates Rule 4 + Rule 1 edge case", () => {
    const policy: PolicyEvaluationResult = {
      decision: "denied",
      rulesTriggered: ["Rule 4", "Rule 1"],
      reasons: ["Damaged", "Late"],
    };
    const result = detectEscalation("The item is broken", policy);
    expect(result.escalate).toBe(true);
    expect(result.reason).toMatch(/45-day/i);
  });

  it("escalates Rule 11 + Rule 4 final sale defective", () => {
    const policy: PolicyEvaluationResult = {
      decision: "manual_review",
      rulesTriggered: ["Rule 11", "Rule 4"],
      reasons: ["Final sale", "Damaged"],
    };
    const result = detectEscalation("Shirt arrived ripped", policy);
    expect(result.escalate).toBe(true);
    expect(result.reason).toMatch(/Final-sale/i);
  });

  it("does not escalate when only Rule 1 applies", () => {
    const policy: PolicyEvaluationResult = {
      decision: "denied",
      rulesTriggered: ["Rule 1"],
      reasons: ["Late"],
    };
    expect(detectEscalation("Please refund anyway", policy).escalate).toBe(false);
  });
});
