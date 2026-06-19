/**
 * Shared helpers for live-server QA scripts (comprehensive, criteria audit, gate).
 */

export class QaCollector {
  constructor() {
    /** @type {Array<{ id: string; phase: string; pass: boolean; note: string; knownGap?: boolean; severity?: string }>} */
    this.results = [];
  }

  /**
   * @param {{ id: string; phase: string; pass: boolean; note: string; knownGap?: boolean; severity?: 'pass' | 'fail' | 'gap' }} entry
   */
  record({ id, phase, pass, note, knownGap = false, severity }) {
    const resolvedSeverity = severity ?? (knownGap ? "gap" : pass ? "pass" : "fail");
    this.results.push({ id, phase, pass, note, knownGap, severity: resolvedSeverity });
    const tag = knownGap || resolvedSeverity === "gap" ? "GAP" : pass ? "PASS" : "FAIL";
    console.log(`${tag} [${phase}] ${id}: ${note}`);
  }

  get passed() {
    return this.results.filter((r) => r.pass).length;
  }

  get gaps() {
    return this.results.filter((r) => !r.pass && (r.knownGap || r.severity === "gap")).length;
  }

  get failures() {
    return this.results.filter((r) => !r.pass && !r.knownGap && r.severity !== "gap").length;
  }

  printSummary(title = "Summary") {
    console.log(
      `\n--- ${title}: ${this.passed}/${this.results.length} passed · ${this.gaps} known gaps · ${this.failures} failures ---`
    );
  }

  printByPhase() {
    /** @type {Record<string, { pass: number; total: number }>} */
    const byPhase = {};
    for (const r of this.results) {
      if (!byPhase[r.phase]) byPhase[r.phase] = { pass: 0, total: 0 };
      byPhase[r.phase].total++;
      if (r.pass) byPhase[r.phase].pass++;
    }
    for (const [phase, stats] of Object.entries(byPhase)) {
      console.log(`  ${phase}: ${stats.pass}/${stats.total}`);
    }
  }

  exitIfFailed() {
    if (this.failures > 0) process.exit(1);
  }
}

/**
 * @param {string} [baseUrl]
 */
export function createQaClient(baseUrl = process.env.QA_BASE_URL ?? "http://localhost:3000") {
  async function json(path, init) {
    const res = await fetch(`${baseUrl}${path}`, {
      headers: { "Content-Type": "application/json" },
      ...init,
    });
    const body = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, body };
  }

  async function session(customerId) {
    const { ok, body } = await json("/api/sessions", {
      method: "POST",
      body: JSON.stringify({ customerId }),
    });
    if (!ok) throw new Error(body.error ?? "session failed");
    return body.sessionId;
  }

  async function chat(sessionId, customerId, orderId, message) {
    return json("/api/chat", {
      method: "POST",
      body: JSON.stringify({ sessionId, customerId, orderId, message }),
    });
  }

  /** Identity → order ID → confirm order (portal verification flow). */
  async function completeVerification(sessionId, customerId, orderId) {
    await chat(sessionId, customerId, orderId, "yes");
    await chat(sessionId, customerId, orderId, orderId);
    await chat(sessionId, customerId, orderId, "yes");
  }

  async function verifiedChat(customerId, orderId, refundMessage) {
    const sid = await session(customerId);
    await completeVerification(sid, customerId, orderId);
    return chat(sid, customerId, orderId, refundMessage);
  }

  async function probeServer(timeoutMs = 2500) {
    try {
      const res = await fetch(`${baseUrl}/api/customers?limit=1`, {
        signal: AbortSignal.timeout(timeoutMs),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async function probeVoice(timeoutMs = 2500) {
    try {
      const res = await fetch(`${baseUrl}/api/voice`, {
        signal: AbortSignal.timeout(timeoutMs),
      });
      return res.json();
    } catch {
      return { available: false };
    }
  }

  async function probeSse() {
    try {
      const res = await fetch(`${baseUrl}/api/logs/stream`, {
        signal: AbortSignal.timeout(3000),
      });
      const ok = res.ok && (res.headers.get("content-type") ?? "").includes("text/event-stream");
      res.body?.cancel?.();
      return ok;
    } catch {
      return false;
    }
  }

  return {
    baseUrl,
    json,
    session,
    chat,
    completeVerification,
    verifiedChat,
    probeServer,
    probeVoice,
    probeSse,
  };
}

/** Vitest files for fast offline policy / logic gate (no LLM live test). */
export const FAST_TEST_FILES = [
  "__tests__/policy-engine.test.ts",
  "__tests__/policy-document.test.ts",
  "__tests__/policy-rules.test.ts",
  "__tests__/config.test.ts",
  "__tests__/comprehensive-qa.test.ts",
  "__tests__/verification-flow.test.ts",
  "__tests__/verification-state.test.ts",
  "__tests__/escalation.test.ts",
  "__tests__/handle-message.test.ts",
  "__tests__/agent-tools-context.test.ts",
  "__tests__/refund-ledger.test.ts",
  "__tests__/trace-labels.test.ts",
  "__tests__/trace-utils.test.ts",
  "__tests__/trace-visual.test.ts",
  "__tests__/voice-transcribe.test.ts",
  "__tests__/voice-recorder.test.ts",
  "__tests__/intent.test.ts",
  "__tests__/router.test.ts",
  "__tests__/portal-scenarios.test.ts",
  "__tests__/prompts.test.ts",
  "__tests__/tools.test.ts",
  "__tests__/tools-extended.test.ts",
  "__tests__/utils.test.ts",
  "__tests__/integration.test.ts",
];
