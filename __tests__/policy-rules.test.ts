import { describe, it, expect } from "vitest";
import { POLICY_RULES, ruleNumberToId } from "@/lib/policy/rules";
import { REFUND_WINDOW_DAYS } from "@/lib/policy/engine";

describe("policy rules catalog", () => {
  it("defines 11 rules with sequential numbers", () => {
    expect(POLICY_RULES).toHaveLength(11);
    POLICY_RULES.forEach((rule, i) => {
      expect(rule.number).toBe(i + 1);
      expect(rule.id).toBe(`rule-${i + 1}`);
    });
  });

  it("maps rule numbers to ids", () => {
    expect(ruleNumberToId(1)).toBe("rule-1");
    expect(ruleNumberToId(11)).toBe("rule-11");
  });

  it("Rule 1 title matches engine window", () => {
    const rule1 = POLICY_RULES.find((r) => r.number === 1)!;
    expect(rule1.title).toContain(String(REFUND_WINDOW_DAYS));
  });

  it("includes no-LLM-override rule", () => {
    const rule10 = POLICY_RULES.find((r) => r.number === 10)!;
    expect(rule10.title.toLowerCase()).toContain("llm");
  });

  it("includes final sale rule", () => {
    const rule11 = POLICY_RULES.find((r) => r.number === 11)!;
    expect(rule11.title).toMatch(/final sale/i);
  });
});
