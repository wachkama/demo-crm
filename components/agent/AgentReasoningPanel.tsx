"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  Brain,
  CheckCircle2,
  Circle,
  Clock,
  GitBranch,
  Loader2,
  Radio,
  XCircle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from "@/components/ui/accordion";
import { useAppStore, useSessionLogs } from "@/lib/store";
import {
  buildPipelineTelemetry,
  buildReasoningMilestones,
  summarizeTelemetry,
} from "@/lib/trace-labels";
import { getPayloadBlockClasses } from "@/lib/trace-visual";
import type { TraceVisualStatus } from "@/lib/trace-visual";
import { TelemetryPipeline } from "@/components/agent/TelemetryPipeline";
import { TelemetryNodeBadge } from "@/components/agent/TelemetryNodeBadge";
import Link from "next/link";

function MilestoneIcon({ status }: { status: TraceVisualStatus }) {
  if (status === "violation") return <XCircle className="h-4 w-4 shrink-0 text-danger" />;
  if (status === "retry") return <Clock className="h-4 w-4 shrink-0 text-warning" />;
  return <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />;
}

export function AgentReasoningPanel() {
  const sessionId = useAppStore((s) => s.sessionId);
  const isProcessing = useAppStore((s) => s.isProcessing);
  const sseConnected = useAppStore((s) => s.sseConnected);
  const activeTraceStepId = useAppStore((s) => s.activeTraceStepId);
  const sessionLogs = useSessionLogs(sessionId);
  const bottomRef = useRef<HTMLDivElement>(null);

  const milestones = useMemo(
    () => buildReasoningMilestones(sessionLogs, sessionId),
    [sessionLogs, sessionId]
  );
  const pipeline = useMemo(
    () => buildPipelineTelemetry(sessionLogs, { isProcessing }),
    [sessionLogs, isProcessing]
  );
  const telemetry = useMemo(() => summarizeTelemetry(sessionLogs), [sessionLogs]);

  const defaultOpen = milestones.length
    ? [milestones[milestones.length - 1].id]
    : [];

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [milestones.length, isProcessing]);

  return (
    <Card className="flex h-full min-h-0 flex-col overflow-hidden">
      <CardHeader className="shrink-0 border-b border-border py-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Brain className="h-4 w-4 text-info" />
            Agent Reasoning
          </CardTitle>
          <div className="flex items-center gap-1.5">
            {sseConnected ? (
              <Badge variant="live" className="gap-1 text-[10px]">
                <Radio className="h-2.5 w-2.5" /> Live
              </Badge>
            ) : (
              <Badge variant="outline" className="text-[10px]">
                Connecting…
              </Badge>
            )}
            {isProcessing && (
              <Badge variant="info" className="gap-1 text-[10px]">
                <Loader2 className="h-2.5 w-2.5 animate-spin" />
                Running
              </Badge>
            )}
          </div>
        </div>
        <p className="text-[11px] text-muted-foreground">
          Real-time tool calls, policy checks, and decisions
        </p>
      </CardHeader>

      <div className="shrink-0 border-b border-border px-3 py-2">
        <TelemetryPipeline stages={pipeline} compact />
      </div>

      <div className="grid shrink-0 grid-cols-3 gap-2 border-b border-border px-3 py-2 text-center">
        <div>
          <p className="font-telemetry text-[10px] text-muted-foreground">Tools</p>
          <p className="text-sm font-semibold">{telemetry.toolCalls}</p>
        </div>
        <div>
          <p className="font-telemetry text-[10px] text-muted-foreground">Retries</p>
          <p className="text-sm font-semibold text-warning">{telemetry.retries}</p>
        </div>
        <div>
          <p className="font-telemetry text-[10px] text-muted-foreground">Exec</p>
          <p className="text-sm font-semibold">
            {telemetry.totalMs > 0 ? `${telemetry.totalMs}ms` : "—"}
          </p>
        </div>
      </div>

      <ScrollArea className="min-h-0 flex-1" viewportClassName="p-4">
        {!sessionId ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <GitBranch className="mb-3 h-8 w-8 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">Start a session to see agent reasoning</p>
          </div>
        ) : milestones.length === 0 ? (
          <div className="space-y-2">
            {[
              "Session Initialized",
              "Customer Loaded",
              "Order Retrieved",
              "Refund Policy Loaded",
              "Policy Rules Evaluated",
              "Final Decision Generated",
            ].map((label, i) => (
              <div
                key={label}
                className={`flex items-center gap-2 rounded-md border px-3 py-2 text-sm ${
                  isProcessing && i === 0
                    ? "animate-pulse border-info/40 bg-info/5 text-info"
                    : "border-dashed border-border text-muted-foreground"
                }`}
              >
                {isProcessing && i === 0 ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Circle className="h-4 w-4 opacity-30" />
                )}
                {label}
              </div>
            ))}
          </div>
        ) : (
          <Accordion defaultOpen={defaultOpen}>
            {milestones.map((m) => (
              <AccordionItem
                key={m.id}
                id={m.id}
                className={
                  activeTraceStepId?.includes(String(m.id)) ? "ring-1 ring-info/30" : undefined
                }
              >
                {m.expandable ? (
                  <>
                    <AccordionTrigger id={m.id}>
                      <div className="flex flex-1 items-center gap-2 pr-2">
                        <MilestoneIcon status={m.status} />
                        <TelemetryNodeBadge tool={m.tool} />
                        <div className="min-w-0 flex-1 text-left">
                          <p className="text-sm font-medium leading-tight">{m.label}</p>
                          {m.detail && (
                            <p className="truncate text-[10px] text-muted-foreground">{m.detail}</p>
                          )}
                        </div>
                        {m.duration && (
                          <span className="shrink-0 font-telemetry text-[10px] text-muted-foreground">
                            {m.duration}
                          </span>
                        )}
                      </div>
                    </AccordionTrigger>
                    <AccordionContent id={m.id}>
                      <div className="space-y-2">
                        <div>
                          <p className="mb-1 text-[10px] uppercase text-muted-foreground">Tool</p>
                          <p className="font-telemetry text-xs">{m.tool}</p>
                        </div>
                        {Object.keys(m.input).length > 0 && (
                          <div>
                            <p className="mb-1 text-[10px] uppercase text-muted-foreground">Input</p>
                            <pre className={getPayloadBlockClasses("input", m.status)}>
                              {JSON.stringify(m.input, null, 2)}
                            </pre>
                          </div>
                        )}
                        {Object.keys(m.output).length > 0 && (
                          <div>
                            <p className="mb-1 text-[10px] uppercase text-muted-foreground">Output</p>
                            <pre className={getPayloadBlockClasses("output", m.status)}>
                              {JSON.stringify(m.output, null, 2)}
                            </pre>
                          </div>
                        )}
                      </div>
                    </AccordionContent>
                  </>
                ) : (
                  <div className="flex items-center gap-2 px-4 py-3">
                    <MilestoneIcon status={m.status} />
                    <TelemetryNodeBadge tool={m.tool} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{m.label}</p>
                      {m.detail && (
                        <p className="text-[10px] text-muted-foreground">{m.detail}</p>
                      )}
                    </div>
                    {m.duration && (
                      <span className="font-telemetry text-[10px] text-muted-foreground">
                        {m.duration}
                      </span>
                    )}
                  </div>
                )}
              </AccordionItem>
            ))}
          </Accordion>
        )}
        <div ref={bottomRef} />
      </ScrollArea>

      <CardContent className="shrink-0 border-t border-border p-2">
        <Link
          href="/ops"
          className="flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] text-primary hover:bg-primary/5"
        >
          <GitBranch className="h-3 w-3" />
          Open full Agent Operations →
        </Link>
      </CardContent>
    </Card>
  );
}
