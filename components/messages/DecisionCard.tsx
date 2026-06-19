"use client";

import { Badge } from "@/components/ui/badge";
import { CheckCircle2, ShieldAlert, AlertTriangle } from "lucide-react";
import { mapDecisionToVisualStatus } from "@/lib/trace-visual";
import type { RefundDecision } from "@/lib/types";

export function DecisionCard({
  decision,
  reason,
  rulesTriggered = [],
  confidence,
}: {
  decision: RefundDecision;
  reason?: string;
  rulesTriggered?: string[];
  confidence?: number;
}) {
  const status = mapDecisionToVisualStatus(decision);
  const Icon =
    status === "success" ? CheckCircle2 : status === "violation" ? ShieldAlert : AlertTriangle;
  const colorClass =
    status === "success" ? "text-success" : status === "violation" ? "text-danger" : "text-warning";

  return (
    <div className="surface-card mt-3 p-4">
      <div className="mb-3 flex items-center gap-2">
        <Icon className={`h-4 w-4 ${colorClass}`} />
        <span className="font-ui text-xs font-medium text-muted">Refund Decision</span>
      </div>
      <p className={`font-telemetry mb-3 text-lg font-semibold uppercase ${colorClass}`}>
        {decision.replace("_", " ")}
      </p>
      {reason && (
        <div className="mb-3">
          <p className="mb-1 text-[11px] text-muted">Reason</p>
          <p className="text-sm text-foreground/80">{reason}</p>
        </div>
      )}
      {rulesTriggered.length > 0 && (
        <div className="mb-3">
          <p className="mb-1.5 text-[11px] text-muted">Rules Triggered</p>
          <div className="flex flex-wrap gap-1">
            {rulesTriggered.map((r) => (
              <Badge key={r} variant="outline">
                {r}
              </Badge>
            ))}
          </div>
        </div>
      )}
      {confidence !== undefined && (
        <div className="flex items-center justify-between border-t border-border pt-3 text-xs">
          <span className="text-muted">Confidence</span>
          <span className="font-telemetry font-medium">{confidence}%</span>
        </div>
      )}
    </div>
  );
}
