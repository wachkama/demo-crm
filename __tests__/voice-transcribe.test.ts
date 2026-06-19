import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const mockCreate = vi.fn();

vi.mock("openai", () => ({
  default: class MockOpenAI {
    audio = { transcriptions: { create: mockCreate } };
    constructor() {}
  },
}));

import {
  hasVoiceTranscription,
  hasVoiceSynthesis,
  transcribeAudio,
} from "@/lib/voice/transcribe";

describe("voice transcribe", () => {
  const env = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...env };
  });

  afterEach(() => {
    process.env = env;
  });

  it("detects STT availability from env keys", () => {
    delete process.env.GROQ_API_KEY;
    delete process.env.OPENAI_API_KEY;
    expect(hasVoiceTranscription()).toBe(false);

    process.env.GROQ_API_KEY = "gsk-test";
    expect(hasVoiceTranscription()).toBe(true);
  });

  it("detects TTS availability from OpenAI key only", () => {
    delete process.env.OPENAI_API_KEY;
    expect(hasVoiceSynthesis()).toBe(false);
    process.env.OPENAI_API_KEY = "sk-test";
    expect(hasVoiceSynthesis()).toBe(true);
  });

  it("transcribes via Groq when key is set", async () => {
    process.env.GROQ_API_KEY = "gsk-test";
    delete process.env.OPENAI_API_KEY;
    mockCreate.mockResolvedValue({ text: "  refund my boots  " });

    const text = await transcribeAudio(Buffer.from("fake-audio"), "audio/webm");
    expect(text).toBe("refund my boots");
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ model: "whisper-large-v3-turbo" })
    );
  });

  it("throws when no STT keys configured", async () => {
    delete process.env.GROQ_API_KEY;
    delete process.env.OPENAI_API_KEY;
    await expect(transcribeAudio(Buffer.from("x"), "audio/webm")).rejects.toThrow(
      /unavailable/i
    );
  });

  it("falls back to OpenAI when Groq returns empty", async () => {
    process.env.GROQ_API_KEY = "gsk-test";
    process.env.OPENAI_API_KEY = "sk-test";
    mockCreate
      .mockResolvedValueOnce({ text: "  " })
      .mockResolvedValueOnce({ text: "hello from openai" });

    const text = await transcribeAudio(Buffer.from("x"), "audio/webm");
    expect(text).toBe("hello from openai");
    expect(mockCreate).toHaveBeenCalledTimes(2);
  });
});
