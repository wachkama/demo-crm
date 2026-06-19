import type { AgentLogEvent } from "@/lib/types";
import { logEventKey, mapLogToVisualStatus, type TraceVisualStatus } from "@/lib/trace-visual";

export interface TraceStep {
  id: string;
  step: string;
  tool: string;
  status: TraceVisualStatus;
  duration: string;
  input: Record<string, unknown>;
  output: Record<string, unknown>;
  timestamp: string;
  sessionId: string;
}

export function agentLogToTraceStep(
  log: AgentLogEvent,
  durationMs: number | null
): TraceStep {
  return {
    id: logEventKey(log),
    step: String(log.step),
    tool: log.tool,
    status: mapLogToVisualStatus(log),
    duration: durationMs !== null ? `${durationMs}ms` : "—",
    input: log.input,
    output: log.output,
    timestamp: log.timestamp,
    sessionId: log.sessionId,
  };
}

export function buildTraceSteps(logs: AgentLogEvent[]): TraceStep[] {
  const filtered = logs.filter(
    (l) => l.tool !== "sse_connect" && l.tool !== "collectRequest"
  );

  return filtered.map((log, i, arr) => {
    const prev = arr[i - 1];
    const durationMs = prev
      ? new Date(log.timestamp).getTime() - new Date(prev.timestamp).getTime()
      : null;
    return agentLogToTraceStep(log, durationMs);
  });
}

export function filterLogsBySession(
  logs: AgentLogEvent[],
  sessionId: string | "all"
): AgentLogEvent[] {
  if (sessionId === "all") return logs;
  return logs.filter((l) => l.sessionId === sessionId);
}
