"use client";

import { useEffect } from "react";
import { useAppStore } from "@/lib/store";
import type { AgentLogEvent } from "@/lib/types";
import { logEventKey } from "@/lib/trace-visual";

/**
 * Single app-wide SSE subscription.
 * All trace frames flow into Zustand — Customer Portal + Admin Dashboard stay in sync.
 */
export function AgentStreamProvider({ children }: { children: React.ReactNode }) {
  const mergeLogs = useAppStore((s) => s.mergeLogs);
  const addLog = useAppStore((s) => s.addLog);
  const setSseConnected = useAppStore((s) => s.setSseConnected);

  useEffect(() => {
    let closed = false;
    let eventSource: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const hydrate = async () => {
      try {
        const res = await fetch("/api/logs");
        const data = await res.json();
        if (data.logs) mergeLogs(data.logs as AgentLogEvent[]);
      } catch {
        // hydration optional on boot
      }
    };

    const connect = () => {
      if (closed) return;
      eventSource = new EventSource("/api/logs/stream");

      eventSource.onmessage = (event) => {
        const log = JSON.parse(event.data) as AgentLogEvent;
        if (log.tool === "sse_connect") {
          setSseConnected(true);
          return;
        }
        addLog(log);
        setSseConnected(true);
      };

      eventSource.onerror = () => {
        setSseConnected(false);
        eventSource?.close();
        if (!closed) {
          retryTimer = setTimeout(connect, 3000);
        }
      };
    };

    hydrate().then(connect);

    return () => {
      closed = true;
      if (retryTimer) clearTimeout(retryTimer);
      eventSource?.close();
      setSseConnected(false);
    };
  }, [addLog, mergeLogs, setSseConnected]);

  return <>{children}</>;
}
