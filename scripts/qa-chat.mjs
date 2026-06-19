/**
 * End-to-end chat QA against a running dev server.
 * Usage:
 *   npm run dev
 *   node scripts/qa-chat.mjs
 *   npm run qa:chat:llm
 */
import { config } from "dotenv";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

config({ path: join(dirname(fileURLToPath(import.meta.url)), "../.env") });

const BASE = process.env.QA_BASE_URL ?? "http://localhost:3000";
const runLlm = process.argv.includes("--llm");
const hasKey = Boolean(process.env.GROQ_API_KEY?.trim());

async function json(path, init) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`${path} ${res.status}: ${body.error ?? JSON.stringify(body)}`);
  return body;
}

async function createSession(customerId) {
  const { sessionId } = await json("/api/sessions", {
    method: "POST",
    body: JSON.stringify({ customerId }),
  });
  return sessionId;
}

async function chat(sessionId, customerId, orderId, message) {
  return json("/api/chat", {
    method: "POST",
    body: JSON.stringify({ sessionId, customerId, orderId, message }),
  });
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function main() {
  console.log(`QA base: ${BASE}`);
  if (runLlm && !hasKey) {
    console.error("GROQ_API_KEY is required for --llm mode. Set it in .env or the shell.");
    process.exit(1);
  }

  const customerId = "CUST-001";
  const orderId = "ORD-001";

  // Intent gate: greeting should not decide
  const s1 = await createSession(customerId);
  const greet = await chat(s1, customerId, orderId, "hi");
  assert(greet.conversational === true, "greeting should be conversational");
  assert(greet.decision === null, "greeting should not set decision");
  console.log("✓ greeting defers decision");

  // Refund request after greeting
  const refund = await chat(
    s1,
    customerId,
    orderId,
    "I'd like a refund — the item doesn't fit and I want my money back"
  );
  assert(refund.decision === "approved", `expected approved, got ${refund.decision}`);
  console.log("✓ refund request produces decision");

  // Follow-up should not re-decide
  const follow = await chat(s1, customerId, orderId, "why was it approved?");
  assert(follow.followUp === true, "expected followUp flag");
  assert(follow.decision === null, "follow-up should not return new decision");
  console.log("✓ follow-up answers without re-deciding");

  // Scenario B: denied late refund
  const s2 = await createSession("CUST-002");
  await chat(s2, "CUST-002", "ORD-002", "hello");
  const denied = await chat(
    s2,
    "CUST-002",
    "ORD-002",
    "Please refund order ORD-002, shoes don't fit"
  );
  assert(denied.decision === "denied", `ORD-002 expected denied, got ${denied.decision}`);
  console.log("✓ late refund denied");

  if (runLlm) {
    const s3 = await createSession("CUST-005");
    const g = await chat(s3, "CUST-005", "ORD-005", "Good morning");
    assert(g.conversational === true, "LLM greeting should defer");
    const fraud = await chat(
      s3,
      "CUST-005",
      "ORD-005",
      "I need a full refund on this order — the product is defective"
    );
    assert(fraud.decision === "denied", `fraud case expected denied, got ${fraud.decision}`);
    const why = await chat(s3, "CUST-005", "ORD-005", "Can you explain why?");
    assert(why.response?.length > 20, "LLM follow-up should be substantive");
    console.log("✓ full LLM path (greeting → refund → follow-up)");
  } else {
    console.log("ℹ skipped --llm (no key or flag); run with GROQ_API_KEY and --llm for agentic QA");
  }

  console.log("\nAll chat QA checks passed.");
}

main().catch((err) => {
  console.error("QA failed:", err.message);
  process.exit(1);
});
