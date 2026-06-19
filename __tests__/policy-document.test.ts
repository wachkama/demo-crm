import { describe, it, expect } from "vitest";
import {
  getPolicyCatalogMeta,
  getPolicyMarkdownPath,
  loadPolicyMarkdown,
  POLICY_MARKDOWN_RELATIVE,
} from "@/lib/policy/document";
import { POLICY_RULES } from "@/lib/policy/rules";
import { REFUND_WINDOW_DAYS } from "@/lib/policy/engine";

describe("policy document", () => {
  it("loads markdown from docs/refund-policy.md", async () => {
    const text = await loadPolicyMarkdown();
    expect(text).toContain("Refund Policy");
    expect(text).toContain(`${REFUND_WINDOW_DAYS}-Day`);
    expect(text).toContain("Rule 11");
    expect(text).toContain("Restocking Fee");
  });

  it("catalog meta matches engine and rules catalog", () => {
    const meta = getPolicyCatalogMeta();
    expect(meta.ruleCount).toBe(POLICY_RULES.length);
    expect(meta.refundWindowDays).toBe(REFUND_WINDOW_DAYS);
    expect(meta.documentPath).toBe(POLICY_MARKDOWN_RELATIVE);
    expect(getPolicyMarkdownPath()).toContain("refund-policy.md");
  });
});
