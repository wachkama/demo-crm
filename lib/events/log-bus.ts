import { EventEmitter } from "events";
import type { AgentLogEvent } from "@/lib/types";

export type SessionMessageRole = "user" | "assistant" | "agent" | "system";

export interface SessionMessageEvent {
  kind: "message";
  sessionId: string;
  id: string;
  role: SessionMessageRole;
  content: string;
  timestamp: string;
}

export interface SessionStatusEvent {
  kind: "status";
  sessionId: string;
  status: string;
  note?: string;
  timestamp: string;
}

export type SessionEvent = SessionMessageEvent | SessionStatusEvent;

class LogEventBus extends EventEmitter {
  emitLog(event: AgentLogEvent) {
    this.emit("log", event);
    this.emit(`log:${event.sessionId}`, event);
  }

  subscribe(sessionId: string | null, handler: (event: AgentLogEvent) => void) {
    if (sessionId) {
      this.on(`log:${sessionId}`, handler);
      return () => this.off(`log:${sessionId}`, handler);
    }
    this.on("log", handler);
    return () => this.off("log", handler);
  }

  emitSessionEvent(event: SessionEvent) {
    this.emit(`session:${event.sessionId}`, event);
  }

  subscribeSession(sessionId: string, handler: (event: SessionEvent) => void) {
    this.on(`session:${sessionId}`, handler);
    return () => this.off(`session:${sessionId}`, handler);
  }
}

// Singleton across HMR / multiple module evaluations in dev so that events
// emitted by API routes reach SSE subscribers reliably within one process.
// NOTE: this is in-process only. For horizontal scaling across instances,
// replace this emitter with Redis pub/sub or Postgres LISTEN/NOTIFY.
const globalForBus = globalThis as unknown as { __logEventBus?: LogEventBus };
export const logEventBus = globalForBus.__logEventBus ?? new LogEventBus();
logEventBus.setMaxListeners(0);
if (process.env.NODE_ENV !== "production") {
  globalForBus.__logEventBus = logEventBus;
}

export async function persistAndEmitLog(
  sessionId: string,
  step: number,
  tool: string,
  input: Record<string, unknown>,
  output: Record<string, unknown>,
  status: AgentLogEvent["status"] = "success"
) {
  const event: AgentLogEvent = {
    timestamp: new Date().toISOString(),
    step,
    tool,
    input,
    output,
    status,
    sessionId,
  };

  const { prisma } = await import("@/lib/db");

  await prisma.agentLog.create({
    data: {
      sessionId,
      step,
      tool,
      input: JSON.stringify(input),
      output: JSON.stringify(output),
      status,
    },
  });

  logEventBus.emitLog(event);
  return event;
}

/** Persist a chat message and broadcast it to that session's live subscribers. */
export async function persistAndEmitMessage(params: {
  sessionId: string;
  role: SessionMessageRole;
  content: string;
}) {
  const { prisma } = await import("@/lib/db");
  const row = await prisma.chatMessage.create({
    data: { sessionId: params.sessionId, role: params.role, content: params.content },
  });

  const event: SessionMessageEvent = {
    kind: "message",
    sessionId: params.sessionId,
    id: row.id,
    role: params.role,
    content: params.content,
    timestamp: row.createdAt.toISOString(),
  };
  logEventBus.emitSessionEvent(event);
  return event;
}

/** Update session status and broadcast it to that session's live subscribers. */
export async function setAndEmitStatus(params: {
  sessionId: string;
  status: string;
  note?: string;
}) {
  const { prisma } = await import("@/lib/db");
  await prisma.refundSession.update({
    where: { id: params.sessionId },
    data: { status: params.status },
  });

  const event: SessionStatusEvent = {
    kind: "status",
    sessionId: params.sessionId,
    status: params.status,
    note: params.note,
    timestamp: new Date().toISOString(),
  };
  logEventBus.emitSessionEvent(event);
  return event;
}
