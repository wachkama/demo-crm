"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  CheckCircle2,
  XCircle,
  Clock,
  GitBranch,
  Cpu,
  Headset,
  Send,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from "@/components/ui/accordion";
import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useAppStore, useAdminTraceLogs } from "@/lib/store";
import { buildTraceSteps } from "@/lib/trace-utils";
import {
  buildPipelineTelemetry,
  buildReasoningMilestones,
  getToolDisplayLabel,
  summarizeTelemetry,
} from "@/lib/trace-labels";
import { getPayloadBlockClasses } from "@/lib/trace-visual";
import { TelemetryPipeline } from "@/components/agent/TelemetryPipeline";
import { TelemetryNodeBadge } from "@/components/agent/TelemetryNodeBadge";

function StepIcon({ status }: { status: "success" | "violation" | "retry" }) {
  if (status === "violation") return <XCircle className="h-4 w-4 text-danger" />;
  if (status === "retry") return <Clock className="h-4 w-4 text-warning" />;
  return <CheckCircle2 className="h-4 w-4 text-success" />;
}

interface Session {
  id: string;
  customerId: string;
  status: string;
  decision: string | null;
  customer: { fullName: string };
  _count: { agentLogs: number };
}

export function AgentOperationsCenter() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const adminSessionFilter = useAppStore((s) => s.adminSessionFilter);
  const setAdminSessionFilter = useAppStore((s) => s.setAdminSessionFilter);
  const isProcessing = useAppStore((s) => s.isProcessing);
  const logs = useAppStore((s) => s.logs);
  const traceLogs = useAdminTraceLogs();
  const traceSteps = useMemo(() => buildTraceSteps(traceLogs), [traceLogs]);
  const milestones = useMemo(
    () =>
      adminSessionFilter === "all"
        ? buildReasoningMilestones(traceLogs, traceLogs[traceLogs.length - 1]?.sessionId ?? null)
        : buildReasoningMilestones(traceLogs, adminSessionFilter),
    [traceLogs, adminSessionFilter]
  );
  const pipeline = useMemo(
    () => buildPipelineTelemetry(traceLogs, { isProcessing }),
    [traceLogs, isProcessing]
  );
  const telemetry = useMemo(() => summarizeTelemetry(traceLogs), [traceLogs]);
  const latestLog = logs[logs.length - 1];
  const [agentDraft, setAgentDraft] = useState("");
  const [intervening, setIntervening] = useState(false);

  const loadSessions = () =>
    fetch("/api/sessions")
      .then((r) => r.json())
      .then((d) => setSessions(d.sessions ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));

  useEffect(() => {
    loadSessions();
    const interval = setInterval(loadSessions, 5000);
    return () => clearInterval(interval);
  }, []);

  const activeSession = sessions.find((s) => s.id === adminSessionFilter);

  async function intervene(action: "take_over" | "message" | "release", message?: string) {
    if (!activeSession) return;
    setIntervening(true);
    try {
      await fetch(`/api/sessions/${activeSession.id}/intervene`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, message }),
      });
      if (action === "message") setAgentDraft("");
      await loadSessions();
    } finally {
      setIntervening(false);
    }
  }

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col">
      <div className="border-b border-border px-6 py-4">
        <PageHeader
          title="Agent Operations"
          description="Live telemetry, tool execution traces, and session monitoring — LangSmith-style observability"
        />
        <div className="mt-4 space-y-3">
          <TelemetryPipeline stages={pipeline} />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              { label: "Current Session", value: activeSession?.id.slice(0, 12) ?? "—" },
              { label: "Current Node", value: telemetry.currentNode },
              { label: "Execution Time", value: telemetry.totalMs > 0 ? `${telemetry.totalMs}ms` : "—" },
              { label: "Tool Calls", value: String(telemetry.toolCalls) },
              { label: "Failures / Retries", value: `${telemetry.failures} / ${telemetry.retries}` },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-lg border border-border bg-card px-3 py-2"
              >
                <p className="font-telemetry text-[10px] uppercase text-muted-foreground">
                  {stat.label}
                </p>
                <p className="truncate font-telemetry text-sm font-medium">{stat.value}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid flex-1 grid-cols-12 gap-6 overflow-hidden p-6">
      {/* Live Activity */}
      <div className="col-span-12 flex flex-col overflow-hidden rounded-xl border border-border bg-card lg:col-span-4">
        <div className="border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-info" />
            <h2 className="text-sm font-semibold">Live Agent Activity</h2>
          </div>
        </div>

        <ScrollArea className="flex-1" viewportClassName="p-4 space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-xs">Current Execution</CardTitle>
                <Badge variant={isProcessing ? "info" : "outline"}>
                  {isProcessing ? "Processing" : "Idle"}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-muted">Customer</span>
                <span>{activeSession?.customer.fullName ?? "—"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Status</span>
                <span className={isProcessing ? "text-info" : "text-muted"}>
                  {isProcessing ? "Processing" : "Waiting"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Current Step</span>
                <span className="font-telemetry">
                  {latestLog ? `Step ${latestLog.step}` : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Tool</span>
                <span className="font-telemetry text-info">
                  {latestLog ? `${getToolDisplayLabel(latestLog.tool)}` : "—"}
                </span>
              </div>
            </CardContent>
          </Card>

          <div>
            <p className="mb-2 font-telemetry text-[10px] uppercase text-muted">
              Active Sessions
            </p>
            <select
              value={adminSessionFilter}
              onChange={(e) => setAdminSessionFilter(e.target.value)}
              className="mb-3 w-full rounded-md border border-border bg-background px-3 py-2 font-telemetry text-xs"
            >
              <option value="all">All sessions (live)</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.customer.fullName} · {s._count.agentLogs} traces
                </option>
              ))}
            </select>

            <div className="space-y-2">
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-14 rounded-lg" />
                ))
              ) : sessions.slice(0, 6).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setAdminSessionFilter(s.id)}
                  className={`w-full rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                    adminSessionFilter === s.id
                      ? "border-primary/30 bg-primary/5"
                      : "border-border hover:bg-secondary/60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-medium">{s.customer.fullName}</span>
                    <div className="flex items-center gap-1">
                      {s.status === "requires_human" && <Badge variant="warning">Needs human</Badge>}
                      {s.status === "human_controlled" && <Badge variant="info">Human</Badge>}
                      <Badge
                        variant={
                          s.decision === "approved"
                            ? "success"
                            : s.decision === "denied"
                              ? "destructive"
                              : s.decision === "manual_review"
                                ? "warning"
                                : "outline"
                        }
                      >
                        {s.decision ?? s.status}
                      </Badge>
                    </div>
                  </div>
                  <p className="mt-0.5 font-telemetry text-[10px] text-muted">
                    {s.id.slice(0, 14)}… · {s._count.agentLogs} tool calls
                  </p>
                </button>
              ))}
            </div>
          </div>

          {activeSession && (
            <Card className={activeSession.status === "requires_human" ? "border-warning/40" : undefined}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2 text-xs">
                    <Headset className="h-4 w-4 text-info" /> Intervention
                  </CardTitle>
                  <Badge
                    variant={
                      activeSession.status === "human_controlled"
                        ? "info"
                        : activeSession.status === "requires_human"
                          ? "warning"
                          : "outline"
                    }
                  >
                    {activeSession.status}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                {activeSession.status !== "human_controlled" ? (
                  <Button
                    size="sm"
                    className="w-full"
                    disabled={intervening}
                    onClick={() => intervene("take_over")}
                  >
                    Take over chat
                  </Button>
                ) : (
                  <>
                    <div className="flex gap-2">
                      <Input
                        value={agentDraft}
                        onChange={(e) => setAgentDraft(e.target.value)}
                        placeholder="Message the customer..."
                        className="h-8 text-xs"
                        onKeyDown={(e) =>
                          e.key === "Enter" &&
                          agentDraft.trim() &&
                          intervene("message", agentDraft.trim())
                        }
                      />
                      <Button
                        size="icon"
                        className="h-8 w-8 shrink-0"
                        disabled={intervening || !agentDraft.trim()}
                        onClick={() => intervene("message", agentDraft.trim())}
                      >
                        <Send className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full"
                      disabled={intervening}
                      onClick={() => intervene("release")}
                    >
                      Release back to AI
                    </Button>
                  </>
                )}
              </CardContent>
            </Card>
          )}

          {milestones.length > 0 && (
            <div>
              <p className="mb-2 font-telemetry text-[10px] uppercase text-muted">
                Reasoning Milestones
              </p>
              <div className="space-y-1">
                {milestones.slice(-6).map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-1 rounded border border-border px-2 py-1.5 text-[11px]"
                  >
                    <div className="flex min-w-0 items-center gap-1">
                      <TelemetryNodeBadge tool={m.tool} />
                      <span className="truncate">{m.label}</span>
                    </div>
                    <StepIcon status={m.status} />
                  </div>
                ))}
              </div>
            </div>
          )}

          {!loading && traceSteps.length > 0 && (
            <div>
              <p className="mb-2 font-telemetry text-[10px] uppercase text-muted">
                Recent Tool Calls
              </p>
              <div className="space-y-1">
                {traceSteps.slice(-5).reverse().map((step) => (
                  <div
                    key={step.id}
                    className="flex items-center justify-between gap-1 rounded border border-border px-2 py-1.5 text-[11px]"
                  >
                    <div className="flex min-w-0 items-center gap-1">
                      <TelemetryNodeBadge tool={step.tool} />
                      <span className="truncate font-telemetry">{getToolDisplayLabel(step.tool)}</span>
                    </div>
                    <StepIcon status={step.status} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </ScrollArea>
      </div>

      {/* Trace Timeline */}
      <div className="col-span-12 flex flex-col overflow-hidden rounded-xl border border-border bg-card lg:col-span-8">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <GitBranch className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold">Agent Reasoning Trace</h2>
          <span className="font-telemetry text-[10px] text-muted">
            {traceSteps.length} steps
          </span>
        </div>

        <ScrollArea className="flex-1" viewportClassName="p-4">
          {traceSteps.length === 0 ? (
            <EmptyState
              icon={Cpu}
              title="Awaiting agent execution"
              description="Submit a refund request in the Customer Portal — traces stream here in real time via SSE."
              actionLabel="Open Customer Portal"
              onAction={() => {
                window.open("/portal", "_blank");
              }}
            />
          ) : (
            <Accordion defaultOpen={[traceSteps[traceSteps.length - 1]?.id ?? ""]}>
              {traceSteps.map((step) => (
                <AccordionItem key={step.id} id={step.id}>
                  <AccordionTrigger id={step.id}>
                    <div className="flex items-center gap-3">
                      <StepIcon status={step.status} />
                      <TelemetryNodeBadge tool={step.tool} />
                      <div className="text-left">
                        <p className="text-sm font-medium">{getToolDisplayLabel(step.tool)}</p>
                        <p className="font-telemetry text-[10px] text-muted">{step.tool}</p>
                        <p className="text-[11px] text-muted">
                          Step {step.step} · {step.duration}
                        </p>
                      </div>
                      <Badge variant="outline" className="ml-auto mr-2">
                        {step.status}
                      </Badge>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent id={step.id}>
                    <div className="space-y-3">
                      <div>
                        <p className="mb-1 text-[11px] text-muted">Input</p>
                        <pre className={getPayloadBlockClasses("input", step.status)}>
                          {JSON.stringify(step.input, null, 2)}
                        </pre>
                      </div>
                      <div>
                        <p className="mb-1 text-[11px] text-muted">Output</p>
                        <pre className={getPayloadBlockClasses("output", step.status)}>
                          {JSON.stringify(step.output, null, 2)}
                        </pre>
                      </div>
                    </div>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          )}
        </ScrollArea>
      </div>
      </div>
    </div>
  );
}
