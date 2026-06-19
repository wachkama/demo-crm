#!/usr/bin/env node
/**
 * Phase 2 quality gate — fast offline tests, then live E2E when dev server is up.
 *   npm run qa:gate
 *   npm run dev   # optional — enables live comprehensive + infra probes
 */
import { spawnSync } from "node:child_process";
import { createQaClient, QaCollector } from "./qa-lib.mjs";

const SKIP_E2E = process.argv.includes("--offline");

console.log("╔══════════════════════════════════════╗");
console.log("║     RefundAI Phase 2 Quality Gate    ║");
console.log("╚══════════════════════════════════════╝\n");

// ── Step 1: Fast offline tests ─────────────────────────────────────────────
console.log("▶ Step 1/3 — Fast policy & logic tests (offline)\n");

const fast = spawnSync("node", ["scripts/qa-fast.mjs"], { stdio: "inherit", shell: true });
if (fast.status !== 0) {
  console.error("\n✗ Quality gate aborted at fast tests");
  process.exit(1);
}

// ── Step 2: Full unit suite ────────────────────────────────────────────────
console.log("\n▶ Step 2/3 — Full Vitest suite\n");

const full = spawnSync("npx", ["vitest", "run"], { stdio: "inherit", shell: true });
if (full.status !== 0) {
  console.error("\n✗ Quality gate aborted at full test suite");
  process.exit(1);
}

// ── Step 3: Live E2E (optional) ────────────────────────────────────────────
console.log("\n▶ Step 3/3 — Live server E2E & infra probes\n");

const client = createQaClient();
const collector = new QaCollector();

if (SKIP_E2E) {
  console.log("SKIP — --offline flag set\n");
  printFinal(true);
  process.exit(0);
}

const serverUp = await client.probeServer();
if (!serverUp) {
  console.log(`SKIP — no server at ${client.baseUrl}`);
  console.log("  Start dev server: npm run dev");
  console.log("  Then run:       npm run qa:comprehensive\n");
  printFinal(true);
  process.exit(0);
}

console.log(`Server OK @ ${client.baseUrl}\n`);

// Infra probes (fast)
{
  const { body } = await client.json("/api/customers?limit=50");
  const count = body.pagination?.total ?? body.customers?.length ?? 0;
  collector.record({
    id: "infra-customers",
    phase: "Infra",
    pass: count >= 15,
    note: `${count} CRM profiles (need ≥15)`,
  });

  const { body: scenarios } = await client.json("/api/portal/scenarios");
  collector.record({
    id: "infra-scenarios",
    phase: "Infra",
    pass: (scenarios.scenarios?.length ?? 0) === 15,
    note: `Portal exposes ${scenarios.scenarios?.length ?? 0}/15 scenarios`,
  });

  const { body: policy } = await client.json("/api/policy");
  collector.record({
    id: "infra-policy",
    phase: "Infra",
    pass: (policy.rules?.length ?? 0) >= 11,
    note: `Policy API: ${policy.rules?.length ?? 0} rules`,
  });

  const sseOk = await client.probeSse();
  collector.record({
    id: "infra-sse",
    phase: "Infra",
    pass: sseOk,
    note: sseOk ? "SSE log stream available" : "SSE stream unreachable",
  });

  const voice = await client.probeVoice();
  collector.record({
    id: "infra-voice-stt",
    phase: "Infra",
    pass: voice.available === true,
    note: `Voice STT: ${voice.available ? voice.models?.stt ?? "ok" : "unavailable"}`,
  });
}

// Delegate to comprehensive script for policy E2E scenarios
console.log("\nRunning comprehensive E2E scenarios…\n");

const e2e = spawnSync("node", ["scripts/qa-comprehensive.mjs"], {
  stdio: "inherit",
  shell: true,
  env: { ...process.env, QA_BASE_URL: client.baseUrl },
});

collector.printSummary("Infra probes");
collector.printByPhase();

if (e2e.status !== 0) {
  console.error("\n✗ Quality gate FAILED — comprehensive E2E had failures");
  process.exit(1);
}

printFinal(true);
process.exit(0);

function printFinal(ok) {
  console.log(ok ? "\n✓ Quality gate PASSED" : "\n✗ Quality gate FAILED");
}
