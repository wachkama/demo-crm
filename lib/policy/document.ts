import { readFile } from "fs/promises";
import path from "path";
import { REFUND_WINDOW_DAYS } from "@/lib/policy/engine";
import { POLICY_RULES } from "@/lib/policy/rules";

export const POLICY_MARKDOWN_RELATIVE = "docs/refund-policy.md";

export function getPolicyMarkdownPath(): string {
  return path.join(process.cwd(), POLICY_MARKDOWN_RELATIVE);
}

/** Same markdown the agent loads via `loadRefundPolicy`. */
export async function loadPolicyMarkdown(): Promise<string> {
  return readFile(getPolicyMarkdownPath(), "utf-8");
}

export function getPolicyCatalogMeta() {
  return {
    ruleCount: POLICY_RULES.length,
    refundWindowDays: REFUND_WINDOW_DAYS,
    restockingFeePercent: 15,
    documentPath: POLICY_MARKDOWN_RELATIVE,
    authoritativeEngine: "lib/policy/engine.ts",
  };
}
