import { describe, it, expect } from "vitest";
import {
  classifyIntentHeuristic,
  shouldDeferDecision,
  resolveIntent,
} from "@/lib/agent/intent";

describe("intent gate", () => {
  it("treats pure greetings as deferrable", () => {
    expect(classifyIntentHeuristic("hi", 1)).toBe("greeting");
    expect(classifyIntentHeuristic("Hello!", 1)).toBe("greeting");
    expect(shouldDeferDecision("greeting")).toBe(true);
  });

  it("detects refund requests from problem descriptions", () => {
    expect(classifyIntentHeuristic("I want a refund, my laptop screen is cracked", 1)).toBe(
      "refund_request"
    );
    expect(classifyIntentHeuristic("The boots arrived damaged", 2)).toBe("refund_request");
    expect(shouldDeferDecision("refund_request")).toBe(false);
  });

  it("defers vague short messages after assistant engagement", () => {
    expect(classifyIntentHeuristic("not sure", 2)).toBe("clarify");
    expect(shouldDeferDecision("clarify")).toBe(true);
  });

  it("resolveIntent uses heuristic when no API key", async () => {
    const prev = process.env.GROQ_API_KEY;
    process.env.GROQ_API_KEY = "";
    expect(
      await resolveIntent("hi", {
        customerId: "CUST-001",
        orderId: "ORD-001",
        priorAssistantCount: 1,
      })
    ).toBe("greeting");
    process.env.GROQ_API_KEY = prev;
  });
});
