"use client";

import { cn } from "@/lib/utils";
import type { PipelineStageState } from "@/lib/trace-labels";
import { ArrowRight, CheckCircle2, Circle, Loader2, XCircle } from "lucide-react";

function StageIcon({ status }: { status: PipelineStageState["status"] }) {
  switch (status) {
    case "complete":
      return <CheckCircle2 className="h-3.5 w-3.5 text-success" />;
    case "active":
      return <Loader2 className="h-3.5 w-3.5 animate-spin text-info" />;
    case "error":
      return <XCircle className="h-3.5 w-3.5 text-danger" />;
    default:
      return <Circle className="h-3.5 w-3.5 text-muted-foreground/40" />;
  }
}

export function TelemetryPipeline({
  stages,
  compact = false,
}: {
  stages: PipelineStageState[];
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-1 overflow-x-auto",
        compact ? "py-1" : "rounded-lg border border-border bg-secondary/30 p-3"
      )}
    >
      {stages.map((stage, i) => (
        <div key={stage.id} className="flex shrink-0 items-center gap-1">
          <div
            className={cn(
              "flex items-center gap-1.5 rounded-md border px-2 py-1 font-telemetry transition-all duration-300",
              stage.status === "complete" && "border-success/30 bg-success/5 text-success",
              stage.status === "active" &&
                "animate-pulse border-info/50 bg-info/10 text-info shadow-sm shadow-info/10",
              stage.status === "error" && "border-danger/30 bg-danger/5 text-danger",
              stage.status === "pending" && "border-border bg-background text-muted-foreground"
            )}
          >
            <StageIcon status={stage.status} />
            <span className={cn("font-medium", compact ? "text-[9px]" : "text-[10px]")}>
              {stage.label}
            </span>
            {!compact && stage.durationMs !== null && stage.status === "complete" && (
              <span className="text-[9px] opacity-70">{stage.durationMs}ms</span>
            )}
          </div>
          {i < stages.length - 1 && (
            <ArrowRight className="h-3 w-3 shrink-0 text-muted-foreground/50" />
          )}
        </div>
      ))}
    </div>
  );
}
