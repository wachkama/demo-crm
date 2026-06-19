"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Activity, CheckCircle2, Clock, ExternalLink, Radio, XCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { buttonVariants } from "@/components/ui/button";
import { useAppStore, useAdminTraceLogs } from "@/lib/store";
import { buildTraceSteps } from "@/lib/trace-utils";
import {
  buildPipelineTelemetry,
  buildReasoningMilestones,
  getToolDisplayLabel,
  summarizeTelemetry,
} from "@/lib/trace-labels";
import type { TraceVisualStatus } from "@/lib/trace-visual";
import { cn } from "@/lib/utils";
import { TelemetryPipeline } from "@/components/agent/TelemetryPipeline";
import { TelemetryNodeBadge } from "@/components/agent/TelemetryNodeBadge";

function StepIcon({ status }: { status: TraceVisualStatus }) {
  if (status === "violation") return <XCircle className="h-4 w-4 shrink-0 text-danger" />;
  if (status === "retry") return <Clock className="h-4 w-4 shrink-0 text-warning" />;
  return <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />;
}

export function AdminLiveTracePanel() {
  const sseConnected = useAppStore((s) => s.sseConnected);
  const isProcessing = useAppStore((s) => s.isProcessing);
  const traceLogs = useAdminTraceLogs();

  const traceSteps = useMemo(() => buildTraceSteps(traceLogs), [traceLogs]);
  const milestones = useMemo(
    () =>
      buildReasoningMilestones(
        traceLogs,
        traceLogs[traceLogs.length - 1]?.sessionId ?? null
      ),
    [traceLogs]
  );
  const pipeline = useMemo(
    () => buildPipelineTelemetry(traceLogs, { isProcessing }),
    [traceLogs, isProcessing]
  );
  const telemetry = useMemo(() => summarizeTelemetry(traceLogs), [traceLogs]);

  const recentSteps = traceSteps.slice(-8).reverse();

  return (
    <Card className="mt-6 overflow-hidden">
      <CardHeader className="flex flex-row items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-info" />
          <CardTitle>Live Agent Reasoning</CardTitle>
          {sseConnected ? (
            <Badge variant="live" className="gap-1 text-[10px]">
              <Radio className="h-2.5 w-2.5" /> Live
            </Badge>
          ) : (
            <Badge variant="outline" className="text-[10px]">
              Connecting…
            </Badge>
          )}
        </div>
        <Link
          href="/ops"
          className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
        >
          Full ops center
          <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
        </Link>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">
        <TelemetryPipeline stages={pipeline} />

        <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
          <span>{telemetry.toolCalls} tool calls</span>
          <span>·</span>
          <span>{telemetry.totalMs}ms span</span>
          <span>·</span>
          <span>Current: {telemetry.currentNode}</span>
        </div>

        {recentSteps.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
            Start a refund session on the portal to see agent tool traces stream here in real time.
          </p>
        ) : (
          <ScrollArea className="h-[min(320px,40vh)]">
            <div className="space-y-4 pr-3">
              <div>
                <p className="mb-2 font-telemetry text-[10px] uppercase text-muted-foreground">
                  Recent tool calls
                </p>
                <div className="space-y-1.5">
                  {recentSteps.map((step) => (
                    <div
                      key={step.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <StepIcon status={step.status} />
                        <TelemetryNodeBadge tool={step.tool} />
                        <span className="truncate">{getToolDisplayLabel(step.tool)}</span>
                      </div>
                      <span className="shrink-0 font-telemetry text-[10px] text-muted-foreground">
                        {step.sessionId.slice(0, 8)}…
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {milestones.length > 0 && (
                <div>
                  <p className="mb-2 font-telemetry text-[10px] uppercase text-muted-foreground">
                    Reasoning milestones
                  </p>
                  <div className="space-y-1.5">
                    {milestones.slice(-5).map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <TelemetryNodeBadge tool={m.tool} />
                          <span className="truncate">{m.label}</span>
                        </div>
                        <StepIcon status={m.status} />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </ScrollArea>
        )}
      </CardContent>
    </Card>
  );
}
