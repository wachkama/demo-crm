import { describe, it, expect } from "vitest";
import {
  mapLogToVisualStatus,
  mapDecisionToVisualStatus,
  getTraceRowClasses,
  getPayloadBlockClasses,
} from "@/lib/trace-visual";
import type { AgentLogEvent } from "@/lib/types";

describe("trace-visual", () => {
  it("maps error logs to violation", () => {
    const log: AgentLogEvent = {
      sessionId: "s1",
      step: 1,
      tool: "getCustomerProfile",
      input: {},
      output: {},
      status: "error",
      timestamp: new Date().toISOString(),
    };
    expect(mapLogToVisualStatus(log)).toBe("violation");
  });

  it("maps denied policy evaluation to violation", () => {
    const log: AgentLogEvent = {
      sessionId: "s1",
      step: 5,
      tool: "evaluatePolicy",
      input: {},
      output: { decision: "denied" },
      status: "success",
      timestamp: new Date().toISOString(),
    };
    expect(mapLogToVisualStatus(log)).toBe("violation");
  });

  it("maps refund decisions to visual states", () => {
    expect(mapDecisionToVisualStatus("approved")).toBe("success");
    expect(mapDecisionToVisualStatus("denied")).toBe("violation");
    expect(mapDecisionToVisualStatus("manual_review")).toBe("retry");
  });

  it("produces distinct row classes per status", () => {
    const success = getTraceRowClasses("success", true);
    const violation = getTraceRowClasses("violation", true);
    expect(success).not.toEqual(violation);
    expect(violation).toContain("danger");
  });

  it("tints output payload on violation", () => {
    const block = getPayloadBlockClasses("output", "violation");
    expect(block).toContain("danger");
  });
});
