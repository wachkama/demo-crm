import { describe, it, expect } from "vitest";

const hasKey = Boolean(process.env.GROQ_API_KEY?.trim());
const base = process.env.QA_BASE_URL ?? "http://localhost:3000";

async function json(path: string, init?: RequestInit) {
  const res = await fetch(`${base}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`${path} ${res.status}: ${body.error ?? JSON.stringify(body)}`);
  return body;
}

describe.skipIf(!hasKey)("live LLM chat", () => {
  it(
    "greeting defers, refund decides, follow-up is contextual",
    async () => {
      const customerId = "CUST-001";
      const orderId = "ORD-001";
      const { sessionId } = await json("/api/sessions", {
        method: "POST",
        body: JSON.stringify({ customerId }),
      });

      const greet = await json("/api/chat", {
        method: "POST",
        body: JSON.stringify({ sessionId, customerId, orderId, message: "Hello!" }),
      });
      expect(greet.conversational).toBe(true);
      expect(greet.decision).toBeNull();

      const refund = await json("/api/chat", {
        method: "POST",
        body: JSON.stringify({
          sessionId,
          customerId,
          orderId,
          message: "I need a refund — the jacket doesn't fit and I'd like my money back",
        }),
      });
      expect(refund.decision).toBe("approved");
      expect(refund.response.length).toBeGreaterThan(30);

      const follow = await json("/api/chat", {
        method: "POST",
        body: JSON.stringify({
          sessionId,
          customerId,
          orderId,
          message: "Why was this approved?",
        }),
      });
      expect(follow.followUp).toBe(true);
      expect(follow.response.toLowerCase()).toMatch(/rule|policy|fit|return|approved/);
    },
    60_000
  );
});
