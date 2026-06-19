import { describe, it, expect } from "vitest";
import { routeAfterAgent, routeAfterTools, shouldEscalateForLoop } from "@/lib/agent/router";
import { AIMessage, HumanMessage } from "@langchain/core/messages";

describe("anti-loop router", () => {
  it("routes tool calls to tools node", () => {
    const messages = [
      new HumanMessage("hi"),
      new AIMessage({ content: "", tool_calls: [{ id: "1", name: "verify_policy", args: {} }] }),
    ];
    expect(routeAfterAgent({ messages })).toBe("tools");
  });

  it("finalizes when message budget exceeded", () => {
    const messages = Array.from({ length: 13 }, () => new HumanMessage("x"));
    expect(routeAfterAgent({ messages })).toBe("finalize");
    expect(routeAfterTools({ messages })).toBe("finalize");
    expect(shouldEscalateForLoop(13)).toBe(true);
  });

  it("loops tools back to agent under budget", () => {
    const messages = [new HumanMessage("refund please")];
    expect(routeAfterTools({ messages })).toBe("agent");
  });
});
