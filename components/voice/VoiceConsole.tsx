"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { Mic, MicOff, Volume2, VolumeX, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DecisionCard } from "@/components/messages/DecisionCard";
import { useAppStore, useSessionLogs } from "@/lib/store";
import { motion } from "framer-motion";
import type { RefundDecision } from "@/lib/types";

function Waveform({ active }: { active: boolean }) {
  return (
    <div className="flex h-16 items-center justify-center gap-1">
      {Array.from({ length: 24 }).map((_, i) => (
        <motion.div
          key={i}
          className="w-1 rounded-full bg-info/60"
          animate={
            active
              ? {
                  height: [8, 24 + Math.random() * 20, 8],
                }
              : { height: 4 }
          }
          transition={
            active
              ? {
                  duration: 0.5 + Math.random() * 0.3,
                  repeat: Infinity,
                  repeatType: "reverse",
                  delay: i * 0.04,
                }
              : { duration: 0.3 }
          }
          style={{ height: active ? 16 : 4 }}
        />
      ))}
    </div>
  );
}

export function VoiceConsole() {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [muted, setMuted] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [response, setResponse] = useState("");
  const [decision, setDecision] = useState<RefundDecision | null>(null);
  const [rulesTriggered, setRulesTriggered] = useState<string[]>([]);
  const [confidence, setConfidence] = useState<number | undefined>();
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const { sessionId, customerId, orderId, isProcessing: globalProcessing, setProcessing } =
    useAppStore();
  const sessionLogs = useSessionLogs(sessionId);

  useEffect(() => {
    if (!sessionId) {
      fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerId }),
      })
        .then((r) => r.json())
        .then((d) => {
          if (d.sessionId) useAppStore.getState().setSessionId(d.sessionId);
        })
        .catch(() => {});
    }
  }, [sessionId, customerId]);

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];
      setTranscript("");
      setResponse("");
      setDecision(null);

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        await processVoice(blob);
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch {
      setTranscript("Microphone access denied.");
    }
  }, [customerId, orderId, sessionId]);

  const stopRecording = useCallback(() => {
    mediaRecorderRef.current?.stop();
    setIsRecording(false);
  }, []);

  async function processVoice(audioBlob: Blob) {
    const sid = useAppStore.getState().sessionId;
    if (!sid) return;
    setIsProcessing(true);
    setProcessing(true);
    setTranscript("Transcribing...");

    try {
      const formData = new FormData();
      formData.append("audio", audioBlob, "recording.webm");
      formData.append("sessionId", sid);
      formData.append("customerId", customerId);
      formData.append("orderId", orderId);

      const res = await fetch("/api/voice", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setTranscript(data.transcript ?? "");
      setResponse(data.response ?? "");
      setDecision(data.decision);
      setRulesTriggered(data.rulesTriggered ?? []);
      setConfidence(data.confidence);

      if (data.audioUrl && !muted) {
        const audio = new Audio(data.audioUrl);
        audioRef.current = audio;
        audio.play().catch(() => {});
      }
    } catch (error) {
      setTranscript(`Error: ${error instanceof Error ? error.message : "Unknown"}`);
    } finally {
      setIsProcessing(false);
      setProcessing(false);
    }
  }

  const latestTool = sessionLogs[sessionLogs.length - 1]?.tool;

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mb-6">
        <h1 className="font-ui text-lg font-semibold">Voice Assistant Console</h1>
        <p className="text-xs text-muted">Enterprise AI call center interface</p>
      </div>

      <div className="mx-auto max-w-2xl space-y-4">
        <Card>
          <CardContent className="py-8">
            <Waveform active={isRecording} />
            <div className="flex items-center justify-center gap-2">
              <Button
                variant={isRecording ? "destructive" : "default"}
                onClick={isRecording ? stopRecording : startRecording}
                disabled={isProcessing || globalProcessing}
              >
                {isProcessing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : isRecording ? (
                  <MicOff className="h-4 w-4" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
                {isRecording ? "Stop Listening" : "Start Listening"}
              </Button>
              <Button variant="outline" onClick={() => setMuted((m) => !m)}>
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                {muted ? "Unmute" : "Mute"}
              </Button>
              {audioRef.current && (
                <Button variant="outline" onClick={() => audioRef.current?.play()}>
                  Play Response
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs">Transcript</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-foreground/80">
                {transcript || "Waiting for voice input..."}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-xs">AI Thinking</CardTitle>
                {(isProcessing || globalProcessing) && (
                  <Badge variant="info">Processing</Badge>
                )}
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-foreground/80">
                {isProcessing || globalProcessing
                  ? `Running ${latestTool ?? "agent pipeline"}...`
                  : response
                    ? "Complete"
                    : "Idle"}
              </p>
            </CardContent>
          </Card>
        </div>

        {sessionLogs.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs">Tool Calls</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1">
              {sessionLogs.slice(-5).map((log) => (
                <div
                  key={`${log.sessionId}-${log.step}`}
                  className="flex items-center justify-between rounded border border-border px-3 py-1.5 text-xs"
                >
                  <span className="font-telemetry">{log.tool}()</span>
                  <Badge variant={log.status === "error" ? "destructive" : "success"}>
                    {log.status}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {response && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs">AI Response</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm">{response}</p>
            </CardContent>
          </Card>
        )}

        {decision && (
          <DecisionCard
            decision={decision}
            reason={response}
            rulesTriggered={rulesTriggered}
            confidence={confidence}
          />
        )}
      </div>
    </div>
  );
}
