import { describe, it, expect } from "vitest";
import {
  agentLogToTraceStep,
  buildTraceSteps,
  filterLogsBySession,
} from "@/lib/trace-utils";
import type { AgentLogEvent } from "@/lib/types";

const log = (overrides: Partial<AgentLogEvent>): AgentLogEvent => ({
  timestamp: "2026-06-17T12:00:00.000Z",
  step: 1,
  tool: "lookup_customer",
  input: { customerId: "CUST-001" },
  output: { ok: true },
  status: "success",
  sessionId: "sess-a",
  ...overrides,
});

describe("trace-utils", () => {
  it("builds trace step with duration from previous log", () => {
    const logs = [
      log({ step: 1, timestamp: "2026-06-17T12:00:00.000Z" }),
      log({ step: 2, tool: "verify_policy", timestamp: "2026-06-17T12:00:01.500Z" }),
    ];
    const steps = buildTraceSteps(logs);
    expect(steps).toHaveLength(2);
    expect(steps[1].duration).toBe("1500ms");
    expect(steps[0].duration).toBe("—");
  });

  it("filters sse_connect and collectRequest", () => {
    const logs = [
      log({ tool: "collectRequest" }),
      log({ tool: "sse_connect" }),
      log({ tool: "verify_policy", step: 2 }),
    ];
    expect(buildTraceSteps(logs)).toHaveLength(1);
    expect(buildTraceSteps(logs)[0].tool).toBe("verify_policy");
  });

  it("uses unique logEventKey as step id", () => {
    const a = agentLogToTraceStep(log({ step: 1 }), null);
    const b = agentLogToTraceStep(
      log({ step: 1, timestamp: "2026-06-17T12:00:01.000Z" }),
      1000
    );
    expect(a.id).not.toBe(b.id);
  });

  it("filterLogsBySession returns all or session-scoped logs", () => {
    const logs = [
      log({ sessionId: "sess-a" }),
      log({ sessionId: "sess-b", step: 2 }),
    ];
    expect(filterLogsBySession(logs, "all")).toHaveLength(2);
    expect(filterLogsBySession(logs, "sess-a")).toHaveLength(1);
  });
});
