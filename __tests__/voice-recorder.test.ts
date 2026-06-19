import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { getSupportedAudioMimeType } from "@/lib/voice/recorder";

describe("voice recorder", () => {
  const original = global.MediaRecorder;

  afterEach(() => {
    if (original) global.MediaRecorder = original;
    else delete (global as { MediaRecorder?: unknown }).MediaRecorder;
  });

  it("returns undefined when MediaRecorder is unavailable", () => {
    delete (global as { MediaRecorder?: unknown }).MediaRecorder;
    expect(getSupportedAudioMimeType()).toBeUndefined();
  });

  it("returns first supported mime type", () => {
    global.MediaRecorder = class {
      static isTypeSupported(type: string) {
        return type === "audio/webm;codecs=opus" || type === "audio/mp4";
      }
    } as unknown as typeof MediaRecorder;

    expect(getSupportedAudioMimeType()).toBe("audio/webm;codecs=opus");
  });

  it("falls back to mp4 when webm unsupported", () => {
    global.MediaRecorder = class {
      static isTypeSupported(type: string) {
        return type === "audio/mp4";
      }
    } as unknown as typeof MediaRecorder;

    expect(getSupportedAudioMimeType()).toBe("audio/mp4");
  });
});
