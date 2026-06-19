"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { Mic, MicOff, Loader2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAppStore } from "@/lib/store";
import { getSupportedAudioMimeType } from "@/lib/voice/recorder";
import { cn } from "@/lib/utils";

interface VoiceButtonProps {
  sessionId: string | null;
  customerId: string;
  orderId: string;
  disabled?: boolean;
  className?: string;
}

interface VoiceStatus {
  available: boolean;
  tts?: boolean;
  message?: string;
  models?: { stt?: string; tts?: string | null };
}

export function VoiceButton({
  sessionId,
  customerId,
  orderId,
  disabled,
  className,
}: VoiceButtonProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const mimeTypeRef = useRef("audio/webm");
  const recordStartedAtRef = useRef(0);
  const releasedRef = useRef(false);
  const { addMessage, setFinalDecision, setProcessing, setOrderId } = useAppStore();

  useEffect(() => {
    fetch("/api/voice")
      .then((r) => r.json())
      .then((d: VoiceStatus) => setVoiceStatus(d))
      .catch(() => setVoiceStatus({ available: false, message: "Could not reach voice API" }));
  }, []);

  const voiceAvailable = voiceStatus?.available === true;

  const cleanupStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    mediaRecorderRef.current = null;
  }, []);

  const reportVoiceError = useCallback(
    (message: string) => {
      setLastError(message);
      addMessage({
        id: crypto.randomUUID(),
        role: "system",
        content: message,
        timestamp: new Date().toISOString(),
      });
    },
    [addMessage]
  );

  const startRecording = useCallback(async () => {
    if (isRecording || isProcessing) return;
    releasedRef.current = false;
    chunksRef.current = [];
    setLastError(null);

    const mimeType = getSupportedAudioMimeType();
    if (!mimeType) {
      reportVoiceError("Voice recording is not supported in this browser.");
      return;
    }
    mimeTypeRef.current = mimeType;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      streamRef.current = stream;

      let mediaRecorder: MediaRecorder;
      try {
        mediaRecorder = new MediaRecorder(stream, { mimeType });
      } catch {
        // Some browsers reject explicit mimeType even when isTypeSupported returns true.
        mediaRecorder = new MediaRecorder(stream);
        mimeTypeRef.current = mediaRecorder.mimeType || mimeType;
      }
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: mimeTypeRef.current });
        cleanupStream();
        setIsRecording(false);
        await processVoice(blob);
      };

      mediaRecorder.onerror = () => {
        cleanupStream();
        setIsRecording(false);
        reportVoiceError("Recording failed. Please try again.");
      };

      mediaRecorder.start(200);
      recordStartedAtRef.current = Date.now();
      setIsRecording(true);

      if (releasedRef.current) {
        mediaRecorder.stop();
      }
    } catch (error) {
      cleanupStream();
      setIsRecording(false);
      const name = error instanceof DOMException ? error.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        reportVoiceError("Microphone access denied. Allow microphone access for this site.");
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        reportVoiceError("No microphone found. Connect a mic and try again.");
      } else {
        reportVoiceError(
          error instanceof Error ? error.message : "Could not start recording."
        );
      }
    }
  }, [cleanupStream, isProcessing, isRecording, reportVoiceError]);

  const stopRecording = useCallback(() => {
    releasedRef.current = true;
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    } else {
      cleanupStream();
    }
    setIsRecording(false);
  }, [cleanupStream]);

  async function processVoice(audioBlob: Blob) {
    if (!sessionId) {
      reportVoiceError("Start a session before using voice.");
      return;
    }
    if (!customerId?.trim() || !orderId?.trim()) {
      reportVoiceError("Select a customer and order before using voice.");
      return;
    }

    const durationMs = Date.now() - recordStartedAtRef.current;
    if (audioBlob.size < 500 || durationMs < 800) {
      reportVoiceError("Recording too short — speak for at least 1 second, then stop.");
      return;
    }

    setIsProcessing(true);
    setProcessing(true);
    setLastError(null);

    try {
      const formData = new FormData();
      formData.append("audio", audioBlob, "recording.webm");
      formData.append("mimeType", mimeTypeRef.current);
      formData.append("sessionId", sessionId);
      formData.append("customerId", customerId);
      formData.append("orderId", orderId);

      const res = await fetch("/api/voice", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Voice request failed");

      if (data.transcript) {
        addMessage({
          id: crypto.randomUUID(),
          role: "user",
          content: data.transcript,
          timestamp: new Date().toISOString(),
        });
      }

      addMessage({
        id: crypto.randomUUID(),
        role: "assistant",
        content: data.response,
        timestamp: new Date().toISOString(),
        decision: data.decision ?? undefined,
        rulesTriggered: data.rulesTriggered,
        confidence: data.confidence,
        reason: data.reason ?? data.response,
      });

      if (data.decision) setFinalDecision(data.decision);
      if (data.confirmedOrderId) setOrderId(data.confirmedOrderId);

      if (data.audioUrl) {
        const audio = new Audio(data.audioUrl);
        audio.play().catch(() => {});
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Unknown voice error";
      reportVoiceError(`Voice error: ${msg}`);
    } finally {
      setIsProcessing(false);
      setProcessing(false);
    }
  }

  const handleToggle = () => {
    if (disabled || isProcessing || unavailable || probing) return;
    if (isRecording) {
      stopRecording();
    } else {
      void startRecording();
    }
  };

  const unavailable = voiceStatus !== null && !voiceAvailable;
  const probing = voiceStatus === null;

  const title = unavailable
    ? (voiceStatus?.message ?? "Voice unavailable — set GROQ_API_KEY in .env")
    : isRecording
      ? "Click again to send your message"
      : lastError
        ? lastError
        : voiceStatus?.models?.stt
          ? `Click to speak · STT: ${voiceStatus.models.stt}${voiceStatus.tts ? " · TTS on" : ""}`
          : "Click to start speaking";

  return (
    <div className="flex shrink-0 flex-col items-center gap-1">
      <Button
        variant={isRecording ? "destructive" : "outline"}
        size="icon"
        type="button"
        onClick={handleToggle}
        onContextMenu={(e) => e.preventDefault()}
        disabled={disabled || isProcessing || unavailable || probing}
        title={title}
        aria-label={title}
        aria-pressed={isRecording}
        className={cn(
          "h-11 w-11 touch-none select-none",
          isRecording && "animate-pulse ring-2 ring-danger/50",
          unavailable && "opacity-50",
          lastError && !isRecording && "border-danger/40",
          className
        )}
      >
        {isProcessing || probing ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : isRecording ? (
          <MicOff className="h-4 w-4" />
        ) : unavailable ? (
          <AlertCircle className="h-4 w-4 text-muted-foreground" />
        ) : (
          <Mic className="h-4 w-4" />
        )}
      </Button>
      {lastError && !isRecording && !isProcessing && (
        <span
          className="max-w-[120px] text-center text-[9px] leading-tight text-danger"
          title={lastError}
        >
          {lastError.length > 48 ? `${lastError.slice(0, 45)}…` : lastError}
        </span>
      )}
    </div>
  );
}
