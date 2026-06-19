import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { handleChatMessage } from "@/lib/chat/handle-message";
import {
  hasVoiceSynthesis,
  hasVoiceTranscription,
  transcribeAudio,
} from "@/lib/voice/transcribe";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    if (!hasVoiceTranscription()) {
      return NextResponse.json(
        {
          error:
            "Voice is unavailable — set GROQ_API_KEY or OPENAI_API_KEY for speech-to-text.",
        },
        { status: 503 }
      );
    }

    const formData = await req.formData();
    const audio = formData.get("audio") as Blob | null;
    const sessionId = formData.get("sessionId") as string;
    const customerId = formData.get("customerId") as string;
    const orderId = formData.get("orderId") as string;
    const mimeType = (formData.get("mimeType") as string) || audio?.type || "audio/webm";

    if (!audio || !sessionId || !customerId || !orderId) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const buffer = Buffer.from(await audio.arrayBuffer());
    if (buffer.length < 500) {
      return NextResponse.json(
        { error: "Recording too short. Hold the microphone button a little longer." },
        { status: 422 }
      );
    }

    const transcript = await transcribeAudio(buffer, mimeType);
    if (!transcript) {
      return NextResponse.json(
        { error: "Could not transcribe audio. Please try again." },
        { status: 422 }
      );
    }

    const result = await handleChatMessage({
      sessionId,
      customerId,
      orderId,
      message: transcript,
    });

    let audioDataUri: string | null = null;
    if (hasVoiceSynthesis() && result.response) {
      try {
        const openai = new OpenAI();
        const speech = await openai.audio.speech.create({
          model: "tts-1",
          voice: "nova",
          input: result.response.slice(0, 500),
        });
        const speechBuffer = Buffer.from(await speech.arrayBuffer());
        audioDataUri = `data:audio/mpeg;base64,${speechBuffer.toString("base64")}`;
      } catch {
        // TTS is optional — text response still returned.
      }
    }

    return NextResponse.json({
      transcript,
      ...result,
      audioUrl: audioDataUri,
    });
  } catch (error) {
    console.error("[voice] POST failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Voice processing failed" },
      { status: 500 }
    );
  }
}

export async function GET() {
  const stt = hasVoiceTranscription();
  const tts = hasVoiceSynthesis();

  if (!stt) {
    return NextResponse.json({
      available: false,
      message: "Set GROQ_API_KEY or OPENAI_API_KEY for voice transcription",
    });
  }

  return NextResponse.json({
    available: true,
    tts,
    models: {
      stt: process.env.GROQ_API_KEY?.trim()
        ? "whisper-large-v3-turbo (Groq)"
        : "whisper-1 (OpenAI)",
      tts: tts ? "tts-1" : null,
    },
  });
}
