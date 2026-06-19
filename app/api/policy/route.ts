import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { POLICY_RULES } from "@/lib/policy/rules";
import type { RuleStatus } from "@/lib/policy/rules";
import { getPolicyCatalogMeta, loadPolicyMarkdown } from "@/lib/policy/document";

export async function GET() {
  const sessions = await prisma.refundSession.findMany({
    where: { decision: { not: null } },
    orderBy: { updatedAt: "desc" },
    take: 50,
  });

  const ruleStats: Record<string, { pass: number; fail: number; manual_review: number }> = {};
  for (const rule of POLICY_RULES) {
    ruleStats[rule.id] = { pass: 0, fail: 0, manual_review: 0 };
  }

  for (const session of sessions) {
    const reason = session.reason ?? "";
    const decision = session.decision ?? "denied";

    for (const rule of POLICY_RULES) {
      const triggered =
        reason.includes(`Rule ${rule.number}`) ||
        reason.toLowerCase().includes(rule.title.toLowerCase().split(" ")[0]);

      let status: RuleStatus = "pass";
      if (triggered) {
        if (decision === "manual_review") status = "manual_review";
        else if (decision === "denied") status = "fail";
        else status = "pass";
      }

      ruleStats[rule.id][status]++;
    }
  }

  const rules = POLICY_RULES.map((rule) => {
    const stats = ruleStats[rule.id];
    const total = stats.pass + stats.fail + stats.manual_review;
    let dominantStatus: RuleStatus = "pass";
    if (stats.fail > stats.pass && stats.fail >= stats.manual_review) dominantStatus = "fail";
    else if (stats.manual_review > stats.pass) dominantStatus = "manual_review";

    return {
      ...rule,
      status: total === 0 ? ("pass" as RuleStatus) : dominantStatus,
      triggeredCount: stats.fail + stats.manual_review,
      lastTriggered: sessions[0]?.updatedAt.toISOString() ?? null,
    };
  });

  const document = await loadPolicyMarkdown();

  return NextResponse.json({
    rules,
    document,
    meta: getPolicyCatalogMeta(),
  });
}
