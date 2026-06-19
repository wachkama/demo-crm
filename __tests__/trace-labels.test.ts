import { describe, it, expect } from "vitest";
import {
  buildPipelineTelemetry,
  buildReasoningMilestones,
  getToolDisplayLabel,
  resolveTelemetryNode,
} from "@/lib/trace-labels";
import type { AgentLogEvent } from "@/lib/types";

const baseLog = (overrides: Partial<AgentLogEvent>): AgentLogEvent => ({
  timestamp: "2026-06-17T12:00:00.000Z",
  step: 1,
  tool: "lookup_customer",
  input: {},
  output: {},
  status: "success",
  sessionId: "sess-1",
  ...overrides,
});

describe("trace labels", () => {
  it("maps tools to human labels", () => {
    expect(getToolDisplayLabel("verify_policy")).toBe("Policy Engine Evaluated");
    expect(getToolDisplayLabel("lookup_customer")).toBe("Customer Loaded");
  });

  it("builds reasoning milestones with session init", () => {
    const milestones = buildReasoningMilestones([], "sess-1");
    expect(milestones[0].label).toBe("Session Initialized");
  });

  it("expands policy rules into milestones", () => {
    const logs = [
      baseLog({
        step: 5,
        tool: "verify_policy",
        output: {
          decision: "denied",
          rulesTriggered: ["Rule 1", "Rule 6"],
          reasons: ["Late delivery", "Fraud flag"],
        },
      }),
    ];
    const milestones = buildReasoningMilestones(logs, "sess-1");
    expect(milestones.some((m) => m.label.includes("Rule #1"))).toBe(true);
    expect(milestones.some((m) => m.label === "Fraud Check Failed")).toBe(true);
  });

  it("builds pipeline telemetry stages", () => {
    const logs = [
      baseLog({ tool: "collectRequest", step: 0 }),
      baseLog({ tool: "lookup_customer", step: 1 }),
      baseLog({ tool: "verify_policy", step: 5 }),
      baseLog({ tool: "createDecision", step: 6 }),
    ];
    const stages = buildPipelineTelemetry(logs);
    expect(stages.find((s) => s.id === "entity")?.status).toBe("complete");
    expect(stages.find((s) => s.id === "policy")?.status).toBe("complete");
  });

  it("activates next pipeline stage while processing", () => {
    const logs = [baseLog({ tool: "lookup_customer", step: 1 })];
    const stages = buildPipelineTelemetry(logs, { isProcessing: true });
    expect(stages.find((s) => s.id === "entity")?.status).toBe("complete");
    expect(stages.find((s) => s.id === "database")?.status).toBe("active");
  });

  it("uses unique milestone ids when step numbers repeat", () => {
    const logs = [
      baseLog({
        step: 1,
        tool: "lookup_customer",
        timestamp: "2026-06-17T12:00:00.000Z",
      }),
      baseLog({
        step: 1,
        tool: "get_order_details",
        timestamp: "2026-06-17T12:00:01.000Z",
      }),
    ];
    const milestones = buildReasoningMilestones(logs, "sess-1");
    const ids = milestones.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
