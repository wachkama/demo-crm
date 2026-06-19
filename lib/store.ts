import { useMemo } from "react";
import { create } from "zustand";
import type { AgentLogEvent, RefundDecision } from "@/lib/types";
import { logEventKey } from "@/lib/trace-visual";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system" | "agent";
  content: string;
  timestamp: string;
  decision?: RefundDecision;
  rulesTriggered?: string[];
  confidence?: number;
  reason?: string;
}

interface AppState {
  customerId: string;
  sessionId: string | null;
  orderId: string;
  messages: ChatMessage[];
  logs: AgentLogEvent[];
  sseConnected: boolean;
  activeTraceStepId: string | null;
  adminSessionFilter: string | "all";
  isProcessing: boolean;
  finalDecision: RefundDecision | null;
  setCustomerId: (id: string) => void;
  setOrderId: (id: string) => void;
  setSessionId: (id: string | null) => void;
  addMessage: (message: ChatMessage) => void;
  addLog: (log: AgentLogEvent) => void;
  mergeLogs: (logs: AgentLogEvent[]) => void;
  setLogs: (logs: AgentLogEvent[]) => void;
  setSseConnected: (connected: boolean) => void;
  setActiveTraceStepId: (id: string | null) => void;
  setAdminSessionFilter: (filter: string | "all") => void;
  setProcessing: (v: boolean) => void;
  setFinalDecision: (d: RefundDecision | null) => void;
  reset: () => void;
}

function dedupeLogs(logs: AgentLogEvent[]): AgentLogEvent[] {
  const seen = new Set<string>();
  return logs.filter((log) => {
    const key = logEventKey(log);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export const useAppStore = create<AppState>((set, get) => ({
  customerId: "CUST-001",
  sessionId: null,
  orderId: "ORD-001",
  messages: [],
  logs: [],
  sseConnected: false,
  activeTraceStepId: null,
  adminSessionFilter: "all",
  isProcessing: false,
  finalDecision: null,

  setCustomerId: (customerId) => set({ customerId }),
  setOrderId: (orderId) => set({ orderId }),
  setSessionId: (sessionId) =>
    set({
      sessionId,
      ...(sessionId ? { adminSessionFilter: sessionId } : {}),
    }),

  addMessage: (message) =>
    set((state) => ({ messages: [...state.messages, message] })),

  addLog: (log) => {
    if (log.tool === "sse_connect") return;
    const key = logEventKey(log);
    const { logs } = get();
    if (logs.some((l) => logEventKey(l) === key)) return;
    set({
      logs: [...logs, log],
      activeTraceStepId: key,
    });
  },

  mergeLogs: (incoming) =>
    set((state) => ({
      logs: dedupeLogs([...state.logs, ...incoming]),
    })),

  setLogs: (logs) => set({ logs: dedupeLogs(logs) }),

  setSseConnected: (sseConnected) => set({ sseConnected }),

  setActiveTraceStepId: (activeTraceStepId) => set({ activeTraceStepId }),

  setAdminSessionFilter: (adminSessionFilter) => set({ adminSessionFilter }),

  setProcessing: (isProcessing) => set({ isProcessing }),

  setFinalDecision: (finalDecision) => set({ finalDecision }),

  reset: () =>
    set({
      sessionId: null,
      messages: [],
      isProcessing: false,
      finalDecision: null,
    }),
}));

/** Session-scoped trace frames for customer portal */
export function useSessionLogs(sessionId: string | null) {
  const logs = useAppStore((state) => state.logs);
  return useMemo(
    () => (sessionId ? logs.filter((l) => l.sessionId === sessionId) : logs),
    [logs, sessionId]
  );
}

/** Filtered frames for admin dashboard */
export function useAdminTraceLogs() {
  const logs = useAppStore((state) => state.logs);
  const adminSessionFilter = useAppStore((state) => state.adminSessionFilter);
  return useMemo(
    () =>
      adminSessionFilter === "all"
        ? logs
        : logs.filter((l) => l.sessionId === adminSessionFilter),
    [logs, adminSessionFilter]
  );
}
