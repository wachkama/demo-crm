import { describe, it, expect, afterEach } from "vitest";
import { isDemoSkipVerification } from "@/lib/config";

describe("config", () => {
  const original = process.env.DEMO_SKIP_VERIFICATION;

  afterEach(() => {
    if (original === undefined) delete process.env.DEMO_SKIP_VERIFICATION;
    else process.env.DEMO_SKIP_VERIFICATION = original;
  });

  it("demo skip verification is off by default", () => {
    delete process.env.DEMO_SKIP_VERIFICATION;
    expect(isDemoSkipVerification()).toBe(false);
  });

  it("demo skip verification when env is true", () => {
    process.env.DEMO_SKIP_VERIFICATION = "true";
    expect(isDemoSkipVerification()).toBe(true);
  });
});
