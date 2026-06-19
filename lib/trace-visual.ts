import type { AgentLogEvent } from "@/lib/types";
import type { RefundDecision } from "@/lib/types";
import { cn } from "@/lib/utils";

export type TraceVisualStatus = "success" | "violation" | "retry";

export function logEventKey(log: AgentLogEvent): string {
  return `${log.sessionId}-${log.step}-${log.timestamp}`;
}

export function mapLogToVisualStatus(log: AgentLogEvent): TraceVisualStatus {
  if (log.status === "error") return "violation";
  if (log.status === "retry") return "retry";
  if (log.tool === "sse_connect") return "success";

  const output = log.output;
  if (output && typeof output === "object") {
    if (output.decision === "denied") return "violation";
    if (output.action === "DENY") return "violation";
    if (
      typeof output.reason === "string" &&
      output.reason.toLowerCase().includes("denied")
    ) {
      return "violation";
    }
  }

  return "success";
}

export function mapDecisionToVisualStatus(
  decision: RefundDecision
): TraceVisualStatus {
  if (decision === "approved") return "success";
  if (decision === "denied") return "violation";
  return "retry";
}

const statusPalette = {
  success: {
    border: "border-success/30",
    borderActive: "border-success/50 bg-success/5",
    badge: "border-success/40 bg-success/10 text-success",
    dot: "bg-success",
    panel: "border-success/20 bg-success/5",
    payloadIn: "border-border text-foreground/70 bg-background",
    payloadOut: "border-success/20 text-success/90 bg-success/5",
    message: "border-success/20 bg-success/5",
  },
  violation: {
    border: "border-danger/30",
    borderActive: "border-danger/50 bg-danger/5",
    badge: "border-danger/40 bg-danger/10 text-danger",
    dot: "bg-danger",
    panel: "border-danger/20 bg-danger/5",
    payloadIn: "border-border text-foreground/70 bg-background",
    payloadOut: "border-danger/20 text-danger/90 bg-danger/5",
    message: "border-danger/20 bg-danger/5",
  },
  retry: {
    border: "border-warning/30",
    borderActive: "border-warning/50 bg-warning/5",
    badge: "border-warning/40 bg-warning/10 text-warning",
    dot: "bg-warning",
    panel: "border-warning/20 bg-warning/5",
    payloadIn: "border-border text-foreground/70 bg-background",
    payloadOut: "border-warning/20 text-warning/90 bg-warning/5",
    message: "border-warning/20 bg-warning/5",
  },
} as const;

export function getTraceRowClasses(
  status: TraceVisualStatus,
  isActive: boolean
): string {
  const p = statusPalette[status];
  return cn(
    "relative flex cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors",
    isActive ? p.borderActive : cn(p.border, "hover:bg-secondary/60")
  );
}

export function getTraceStepBadgeClasses(status: TraceVisualStatus): string {
  const p = statusPalette[status];
  return cn(
    "z-10 flex h-6 w-6 items-center justify-center rounded-full border font-telemetry text-[9px] font-bold",
    p.badge
  );
}

export function getStatusDotClasses(status: TraceVisualStatus): string {
  return cn("h-2 w-2 rounded-full", statusPalette[status].dot);
}

export function getComplianceStateClasses(status: TraceVisualStatus): string {
  return cn("rounded-md border p-4 font-telemetry text-xs", statusPalette[status].panel);
}

export function getPayloadBlockClasses(
  kind: "input" | "output" | "metadata",
  status: TraceVisualStatus
): string {
  const base = "overflow-x-auto rounded-md border p-3 font-telemetry text-xs";
  const p = statusPalette[status];

  if (kind === "input") return cn(base, p.payloadIn);
  if (kind === "output") return cn(base, p.payloadOut);
  return cn(base, "border-border text-muted bg-background");
}

export function getMessageBubbleClasses(
  role: "user" | "assistant" | "system" | "agent",
  decision?: RefundDecision
): string {
  const base = "max-w-[85%] rounded-lg border px-4 py-3 text-sm leading-relaxed";

  if (role === "user") {
    return cn(base, "border-border bg-card text-foreground");
  }

  if (role === "agent") {
    return cn(base, "border-info/30 bg-info/5 text-foreground");
  }

  if (decision) {
    const status = mapDecisionToVisualStatus(decision);
    return cn(base, "text-foreground", statusPalette[status].message);
  }

  return cn(base, "border-border bg-card text-foreground/90");
}

export function getComplianceStateMessage(status: TraceVisualStatus): string {
  switch (status) {
    case "violation":
      return "Policy violation detected. Graph runner finalized deny transition.";
    case "retry":
      return "Tool execution retry in progress.";
    default:
      return "Node finalized state modification transitions safely.";
  }
}

export const SCENARIO_COLORS: Record<string, string> = {
  A: "bg-success/20 text-success",
  B: "bg-warning/20 text-warning",
  C: "bg-danger/20 text-danger",
  D: "bg-info/20 text-info",
  E: "bg-danger/20 text-danger",
  F: "bg-warning/20 text-warning",
};
