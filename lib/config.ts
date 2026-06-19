/** Demo mode: skip identity/order verification (local demos only — do not enable in production). */
export function isDemoSkipVerification(): boolean {
  return process.env.DEMO_SKIP_VERIFICATION === "true";
}
