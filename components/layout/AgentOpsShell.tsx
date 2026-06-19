"use client";

import { ShellHeader } from "@/components/layout/PlatformChrome";
import { Badge } from "@/components/ui/badge";
import { StatusDot } from "@/components/shared/empty-state";
import { useAppStore } from "@/lib/store";

export function AgentOpsShell({ children }: { children: React.ReactNode }) {
  const sseConnected = useAppStore((s) => s.sseConnected);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-background">
      <ShellHeader
        current="ops"
        title="Agent Operations Center"
        subtitle="LangGraph traces & tool execution"
        badge={
          <div className="ml-2 flex items-center gap-1.5">
            <StatusDot status={sseConnected ? "live" : "processing"} />
            <Badge variant={sseConnected ? "live" : "outline"} className="text-[10px]">
              {sseConnected ? "SSE Live" : "Connecting"}
            </Badge>
          </div>
        }
      />
      <main className="min-h-0 flex-1 overflow-hidden">{children}</main>
    </div>
  );
}
