"use client";

import { cn } from "@/lib/utils";
import { getTelemetryNodeBadgeClasses, resolveTelemetryNode } from "@/lib/trace-labels";

export function TelemetryNodeBadge({
  tool,
  node,
  className,
}: {
  tool?: string;
  node?: string;
  className?: string;
}) {
  const label = node ?? (tool ? resolveTelemetryNode(tool) : "SYS");

  return (
    <span
      className={cn(
        "shrink-0 rounded border px-1.5 py-0.5 font-telemetry text-[8px] font-bold tracking-wider",
        getTelemetryNodeBadgeClasses(label),
        className
      )}
    >
      {label}
    </span>
  );
}
