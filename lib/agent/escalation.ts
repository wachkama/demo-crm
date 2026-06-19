import type { PolicyEvaluationResult } from "@/lib/types";

const FRUSTRATION_PATTERNS = [
  /\b(speak|talk)\s+(to\s+)?(a\s+)?(human|person|manager|representative|agent)\b/i,
  /\b(real|human)\s+(person|agent)\b/i,
  /\b(lawyer|legal|sue|attorney)\b/i,
  /\b(ridiculous|unacceptable|outrageous|terrible|awful|furious|angry|scam|fraud(?:ulent)?)\b/i,
  /\b(cancel\s+my\s+account|never\s+(shop|buy)\s+again)\b/i,
  /\bthis\s+is\s+(a\s+)?(joke|disgrace)\b/i,
];

export interface EscalationResult {
  escalate: boolean;
  reason: string | null;
}

/**
 * Decide whether a session should be handed to a human. Two triggers:
 *  - the customer signals frustration / explicitly asks for a human
 *  - an ambiguous edge case the deterministic engine can't cleanly resolve
 *    (e.g. damaged goods reported outside the return window — Rule 4 + Rule 1)
 */
export function detectEscalation(
  message: string,
  policyResult?: PolicyEvaluationResult
): EscalationResult {
  if (FRUSTRATION_PATTERNS.some((re) => re.test(message))) {
    return { escalate: true, reason: "Customer signaled frustration or requested a human agent." };
  }

  if (!policyResult) {
    return { escalate: false, reason: null };
  }

  const rules = new Set(policyResult.rulesTriggered);
  if (rules.has("Rule 4") && rules.has("Rule 1")) {
    return {
      escalate: true,
      reason: "Edge case: product reported damaged but outside the 45-day window — needs human judgment.",
    };
  }

  if (rules.has("Rule 11") && rules.has("Rule 4")) {
    return {
      escalate: true,
      reason: "Final-sale item reported defective — requires human review.",
    };
  }

  return { escalate: false, reason: null };
}
