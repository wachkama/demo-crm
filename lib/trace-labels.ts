import type { AgentLogEvent } from "@/lib/types";
import type { TraceVisualStatus } from "@/lib/trace-visual";
import { logEventKey, mapLogToVisualStatus } from "@/lib/trace-visual";

/** LangSmith-style pipeline stages for live telemetry. */
export const TELEMETRY_PIPELINE = [
  { id: "ingestion", label: "INGESTION", tools: ["collectRequest"] },
  {
    id: "entity",
    label: "ENTITY_EXTRACT",
    tools: ["lookup_customer", "getCustomerProfile"],
  },
  {
    id: "database",
    label: "DATABASE_LOOKUP",
    tools: ["get_order_details", "getCustomerOrders", "getRefundHistory"],
  },
  {
    id: "policy",
    label: "POLICY_RULE_GATE",
    tools: ["loadRefundPolicy", "evaluatePolicy", "verify_policy"],
  },
  {
    id: "decision",
    label: "DECISION",
    tools: ["createDecision", "execute_refund", "manager_review", "managerReview"],
  },
  {
    id: "response",
    label: "RESPONSE_GEN",
    tools: ["generateResponse", "createDecision"],
  },
] as const;

const TOOL_LABELS: Record<string, string> = {
  collectRequest: "Request Ingested",
  getCustomerProfile: "Customer Loaded",
  lookup_customer: "Customer Loaded",
  getCustomerOrders: "Orders Retrieved",
  get_order_details: "Order Retrieved",
  getRefundHistory: "Refund History Loaded",
  loadRefundPolicy: "Refund Policy Loaded",
  evaluatePolicy: "Policy Rules Evaluated",
  verify_policy: "Policy Engine Evaluated",
  createDecision: "Final Decision Generated",
  execute_refund: "Refund Executed",
  manager_review: "Manager Review Queued",
  managerReview: "Manager Review Queued",
  anti_loop_escalation: "Anti-Loop Escalation",
  agent_error: "Agent Error — Deterministic Fallback",
  identity_mismatch: "Identity Verification Failed",
  generateResponse: "Response Generated",
};

export interface ReasoningMilestone {
  id: string;
  label: string;
  detail?: string;
  status: TraceVisualStatus;
  duration?: string;
  timestamp?: string;
  tool: string;
  input: Record<string, unknown>;
  output: Record<string, unknown>;
  expandable: boolean;
}

export function getToolDisplayLabel(tool: string): string {
  return TOOL_LABELS[tool] ?? tool.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Map a tool name to a LangSmith-style telemetry node label. */
export function resolveTelemetryNode(tool: string): string {
  for (const stage of TELEMETRY_PIPELINE) {
    if ((stage.tools as readonly string[]).includes(tool)) {
      return stage.label;
    }
  }
  switch (tool) {
    case "session":
      return "INIT";
    case "identity_mismatch":
      return "ENTITY_EXTRACT";
    case "anti_loop_escalation":
    case "agent_error":
      return "ROUTING";
    default:
      return "SYS";
  }
}

const NODE_BADGE_CLASSES: Record<string, string> = {
  INIT: "bg-slate-500/10 text-slate-400 border-slate-500/30",
  INGESTION: "bg-blue-500/10 text-blue-400 border-blue-500/30",
  ENTITY_EXTRACT: "bg-purple-500/10 text-purple-400 border-purple-500/30",
  DATABASE_LOOKUP: "bg-indigo-500/10 text-indigo-400 border-indigo-500/30",
  POLICY_RULE_GATE: "bg-amber-500/10 text-amber-400 border-amber-500/30",
  DECISION: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
  RESPONSE_GEN: "bg-cyan-500/10 text-cyan-400 border-cyan-500/30",
  ROUTING: "bg-rose-500/10 text-rose-400 border-rose-500/30",
  SYS: "bg-secondary text-muted-foreground border-border",
};

export function getTelemetryNodeBadgeClasses(node: string): string {
  return NODE_BADGE_CLASSES[node] ?? NODE_BADGE_CLASSES.SYS;
}

function formatRuleLabel(rule: string): string {
  const num = rule.match(/Rule\s*(\d+)/i)?.[1] ?? rule.replace(/\D/g, "");
  if (num) return `Rule #${num} Evaluated`;
  if (/fraud/i.test(rule)) return "Fraud Check Evaluated";
  if (/eligible|passed/i.test(rule)) return "Eligibility Confirmed";
  return rule;
}

function extractPolicyRuleMilestones(
  log: AgentLogEvent,
  baseId: string
): ReasoningMilestone[] {
  const rules = log.output?.rulesTriggered;
  if (!Array.isArray(rules) || rules.length === 0) return [];

  return rules.map((rule, i) => {
    const ruleStr = String(rule);
    const denied =
      log.output?.decision === "denied" &&
      (ruleStr.includes("1") || ruleStr.includes("3") || ruleStr.includes("6") || ruleStr.includes("11"));
    return {
      id: `${baseId}-rule-${i}`,
      label: formatRuleLabel(ruleStr),
      detail:
        Array.isArray(log.output?.reasons) && log.output.reasons[i]
          ? String(log.output.reasons[i])
          : undefined,
      status: denied ? "violation" : ("success" as TraceVisualStatus),
      tool: log.tool,
      input: log.input,
      output: log.output,
      expandable: true,
      timestamp: log.timestamp,
    };
  });
}

export function buildReasoningMilestones(
  logs: AgentLogEvent[],
  sessionId: string | null
): ReasoningMilestone[] {
  const milestones: ReasoningMilestone[] = [];

  if (sessionId) {
    milestones.push({
      id: `${sessionId}-init`,
      label: "Session Initialized",
      detail: `Session ${sessionId.slice(0, 12)}…`,
      status: "success",
      tool: "session",
      input: {},
      output: { sessionId },
      expandable: false,
    });
  }

  const filtered = logs.filter(
    (l) => l.tool !== "sse_connect" && l.sessionId === (sessionId ?? l.sessionId)
  );

  let prevTs: number | null = null;

  for (const log of filtered) {
    if (log.tool === "collectRequest") {
      prevTs = new Date(log.timestamp).getTime();
      continue;
    }

    const durationMs =
      prevTs !== null ? new Date(log.timestamp).getTime() - prevTs : null;
    prevTs = new Date(log.timestamp).getTime();

    const status = mapLogToVisualStatus(log);
    const baseId = logEventKey(log);

    if (log.tool === "verify_policy" || log.tool === "evaluatePolicy") {
      const ruleMilestones = extractPolicyRuleMilestones(log, baseId);
      if (ruleMilestones.length > 0) {
        milestones.push(...ruleMilestones);
      } else {
        milestones.push({
          id: baseId,
          label: getToolDisplayLabel(log.tool),
          status,
          duration: durationMs !== null ? `${durationMs}ms` : undefined,
          timestamp: log.timestamp,
          tool: log.tool,
          input: log.input,
          output: log.output,
          expandable: true,
        });
      }

      const decision = log.output?.decision;
      const rules = log.output?.rulesTriggered;
      const hasFraudRule =
        Array.isArray(rules) && rules.some((r) => String(r).includes("6"));
      if (decision === "approved" && !hasFraudRule) {
        milestones.push({
          id: `${baseId}-fraud-pass`,
          label: "Fraud Check Passed",
          status: "success",
          tool: log.tool,
          input: {},
          output: log.output,
          expandable: false,
        });
      } else if (hasFraudRule) {
        milestones.push({
          id: `${baseId}-fraud-fail`,
          label: "Fraud Check Failed",
          status: "violation",
          tool: log.tool,
          input: {},
          output: log.output,
          expandable: false,
        });
      }
      continue;
    }

    milestones.push({
      id: baseId,
      label: getToolDisplayLabel(log.tool),
      detail:
        log.output?.decision != null
          ? `Decision: ${String(log.output.decision)}`
          : log.output?.issued != null
            ? log.output.issued
              ? "Refund issued to ledger"
              : "Refund skipped"
            : undefined,
      status,
      duration: durationMs !== null ? `${durationMs}ms` : undefined,
      timestamp: log.timestamp,
      tool: log.tool,
      input: log.input,
      output: log.output,
      expandable: true,
    });
  }

  return milestones;
}

export type PipelineStageStatus = "pending" | "active" | "complete" | "error";

export interface PipelineStageState {
  id: string;
  label: string;
  status: PipelineStageStatus;
  durationMs: number | null;
  toolCount: number;
}

export function buildPipelineTelemetry(
  logs: AgentLogEvent[],
  options?: { isProcessing?: boolean }
): PipelineStageState[] {
  const relevant = logs.filter((l) => l.tool !== "sse_connect");

  const stages: PipelineStageState[] = TELEMETRY_PIPELINE.map((stage) => {
    const stageLogs = relevant.filter((l) =>
      (stage.tools as readonly string[]).includes(l.tool)
    );
    const hasError = stageLogs.some((l) => l.status === "error");
    const hasRetry = stageLogs.some((l) => l.status === "retry");
    const complete = stageLogs.length > 0 && !hasRetry && !hasError;

    let durationMs: number | null = null;
    if (stageLogs.length >= 2) {
      const first = new Date(stageLogs[0].timestamp).getTime();
      const last = new Date(stageLogs[stageLogs.length - 1].timestamp).getTime();
      durationMs = last - first;
    } else if (stageLogs.length === 1) {
      durationMs = 0;
    }

    let status: PipelineStageStatus = "pending";
    if (hasError) status = "error";
    else if (complete) status = "complete";
    else if (stageLogs.length > 0) status = "active";

    return {
      id: stage.id,
      label: stage.label,
      status,
      durationMs,
      toolCount: stageLogs.length,
    };
  });

  if (!options?.isProcessing) {
    return stages;
  }

  const errorIdx = stages.findIndex((s) => s.status === "error");
  if (errorIdx >= 0) {
    return stages;
  }

  const activeIdx = stages.findIndex((s) => s.status === "active");
  if (activeIdx >= 0) {
    return stages;
  }

  const lastCompleteIdx = stages.reduce(
    (acc, s, i) => (s.status === "complete" ? i : acc),
    -1
  );

  const nextIdx = lastCompleteIdx + 1;
  if (nextIdx < stages.length) {
    stages[nextIdx] = { ...stages[nextIdx], status: "active" };
  } else if (stages.length > 0) {
    const last = stages.length - 1;
    stages[last] = { ...stages[last], status: "active" };
  }

  return stages;
}

export function summarizeTelemetry(logs: AgentLogEvent[]) {
  const relevant = logs.filter((l) => l.tool !== "sse_connect");
  const failures = relevant.filter((l) => l.status === "error").length;
  const retries = relevant.filter((l) => l.status === "retry").length;
  const toolCalls = relevant.filter((l) => l.tool !== "collectRequest").length;

  let totalMs = 0;
  if (relevant.length >= 2) {
    totalMs =
      new Date(relevant[relevant.length - 1].timestamp).getTime() -
      new Date(relevant[0].timestamp).getTime();
  }

  const latest = relevant[relevant.length - 1];

  return {
    toolCalls,
    failures,
    retries,
    totalMs,
    currentNode: latest ? getToolDisplayLabel(latest.tool) : "—",
    currentTool: latest?.tool ?? "—",
  };
}
