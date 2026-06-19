import OpenAI from "openai";

export function hasVoiceTranscription(): boolean {
  return Boolean(process.env.GROQ_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim());
}

export function hasVoiceSynthesis(): boolean {
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

function extensionForMime(mimeType: string): string {
  if (mimeType.includes("mp4")) return "mp4";
  if (mimeType.includes("ogg")) return "ogg";
  if (mimeType.includes("wav")) return "wav";
  return "webm";
}

export async function transcribeAudio(buffer: Buffer, mimeType: string): Promise<string> {
  const ext = extensionForMime(mimeType);
  const file = new File([buffer], `recording.${ext}`, { type: mimeType });

  const errors: string[] = [];

  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (groqKey) {
    try {
      const groq = new OpenAI({
        apiKey: groqKey,
        baseURL: "https://api.groq.com/openai/v1",
      });
      const result = await groq.audio.transcriptions.create({
        file,
        model: "whisper-large-v3-turbo",
        language: "en",
        response_format: "json",
      });
      const text = result.text?.trim();
      if (text) return text;
      errors.push("Groq returned an empty transcript.");
    } catch (error) {
      errors.push(
        `Groq: ${error instanceof Error ? error.message : "transcription failed"}`
      );
    }
  }

  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (openaiKey) {
    try {
      const openai = new OpenAI({ apiKey: openaiKey });
      const result = await openai.audio.transcriptions.create({
        file,
        model: "whisper-1",
        language: "en",
      });
      const text = result.text?.trim();
      if (text) return text;
      errors.push("OpenAI returned an empty transcript.");
    } catch (error) {
      errors.push(
        `OpenAI: ${error instanceof Error ? error.message : "transcription failed"}`
      );
    }
  }

  if (!groqKey && !openaiKey) {
    throw new Error(
      "Voice is unavailable — set GROQ_API_KEY or OPENAI_API_KEY for speech-to-text."
    );
  }

  throw new Error(
    errors.length > 0
      ? `Could not transcribe audio. ${errors.join(" ")}`
      : "Could not transcribe audio. Please try again."
  );
}
