#!/usr/bin/env node
/**
 * Fast quality gate — offline policy, verification, and trace tests (no dev server).
 *   npm run qa:fast
 */
import { spawnSync } from "node:child_process";
import { FAST_TEST_FILES } from "./qa-lib.mjs";

console.log("=== QA Fast Gate (offline) ===\n");

const result = spawnSync("npx", ["vitest", "run", ...FAST_TEST_FILES], {
  stdio: "inherit",
  shell: true,
});

if (result.status !== 0) {
  console.error("\nFast gate FAILED");
  process.exit(result.status ?? 1);
}

console.log("\nFast gate PASSED");
process.exit(0);
