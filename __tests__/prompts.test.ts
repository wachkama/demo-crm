import { describe, it, expect } from "vitest";
import {
  getConversationalSystemPrompt,
  buildTerminalFallback,
  formatPolicyReasonForCustomer,
} from "@/lib/prompts/system";

describe("state-specific prompts", () => {
  it("uses collecting prompt by default", () => {
    const prompt = getConversationalSystemPrompt("collecting");
    expect(prompt).toContain("ONE piece of information at a time");
    expect(prompt).not.toContain("STATE: The refund is APPROVED");
  });

  it("uses approved terminal prompt without blending denied instructions", () => {
    const prompt = getConversationalSystemPrompt("approved");
    expect(prompt).toContain("refund is officially APPROVED");
    expect(prompt).not.toContain("STATE: The refund is DENIED");
    expect(prompt).toContain("NEVER use robotic clichés");
  });

  it("injects policy reason into denied prompt", () => {
    const prompt = getConversationalSystemPrompt(
      "denied",
      "the purchase exceeds our 45-day return window"
    );
    expect(prompt).toContain("the purchase exceeds our 45-day return window");
    expect(prompt).toContain("STATE: The refund is DENIED");
  });

  it("strips robotic policy jargon from customer-facing reasons", () => {
    const reason = formatPolicyReasonForCustomer([
      "All policy checks passed. Refund approved.",
      "Your order meets our refund guidelines.",
    ]);
    expect(reason).not.toMatch(/policy checks passed/i);
    expect(reason).toContain("refund guidelines");
  });

  it("builds natural terminal fallbacks", () => {
    expect(buildTerminalFallback("approved", "", "Blue Hoodie")).toContain("Blue Hoodie");
    expect(buildTerminalFallback("denied", "this item was final sale")).toContain("final sale");
    expect(buildTerminalFallback("escalated", "")).toContain("support specialists");
  });
});
