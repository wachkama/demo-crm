"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  Send,
  User,
  Bot,
  Loader2,
  Shield,
  Mic,
  History,
  Headset,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DecisionCard } from "@/components/messages/DecisionCard";
import { VoiceButton } from "@/components/voice/VoiceButton";
import { AgentReasoningPanel } from "@/components/agent/AgentReasoningPanel";
import { PortalScenarioPicker } from "@/components/portal/PortalScenarioPicker";
import { useAppStore } from "@/lib/store";
import { getMessageBubbleClasses } from "@/lib/trace-visual";

const DEMO_HINTS: Record<string, string> = {
  "CUST-001": "Valid refund",
  "CUST-002": "60-day late",
  "CUST-003": "Opened electronics",
  "CUST-004": "Damaged electronics",
  "CUST-005": "Fraud flagged",
  "CUST-006": "VIP exception",
};

interface CustomerProfile {
  id: string;
  fullName: string;
  email: string;
  vipStatus: boolean;
  fraudFlag: boolean;
  accountAgeMonths: number;
  lifetimeSpend: number;
  totalOrders: number;
  orders: { id: string; productName: string }[];
  refundHistory: { approved: boolean; reason: string; amount: number }[];
}

export function CustomerPortal() {
  const [inputId, setInputId] = useState("CUST-001");
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [initError, setInitError] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState(false);
  const [draft, setDraft] = useState("");
  const [demoMode, setDemoMode] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const {
    customerId,
    orderId,
    sessionId,
    messages,
    isProcessing,
    setCustomerId,
    setOrderId,
    setSessionId,
    addMessage,
    setProcessing,
    setFinalDecision,
    reset,
  } = useAppStore();

  const searchParams = useSearchParams();
  const autoInitRef = useRef(false);
  const [liveStatus, setLiveStatus] = useState<string | null>(null);
  const seenEventIds = useRef<Set<string>>(new Set());

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isProcessing]);

  // Subscribe to this session's realtime channel: human-agent interventions and
  // status changes (requires_human / human_controlled) arrive here over SSE.
  useEffect(() => {
    if (!sessionId || !isAuthenticated) return;
    const es = new EventSource(`/api/sessions/${sessionId}/stream`);
    es.onmessage = (e) => {
      const evt = JSON.parse(e.data);
      if (evt.kind === "message") {
        if (seenEventIds.current.has(evt.id)) return;
        seenEventIds.current.add(evt.id);
        if (evt.role === "agent" || evt.role === "system") {
          addMessage({
            id: evt.id,
            role: evt.role,
            content: evt.content,
            timestamp: evt.timestamp,
          });
        }
      } else if (evt.kind === "status") {
        setLiveStatus(evt.status);
      }
    };
    return () => es.close();
  }, [sessionId, isAuthenticated, addMessage]);

  const initializeSession = useCallback(
    async (idOverride?: string, orderOverride?: string | null) => {
      const id = (idOverride ?? inputId).trim().toUpperCase();
      if (!id) return;
      setIsInitializing(true);
      setInitError(null);
      reset();
      setDemoMode(false);

      try {
        const profileRes = await fetch(`/api/customers/${id}`);
        const profileData = await profileRes.json();
        if (!profileRes.ok) throw new Error(profileData.error ?? "Customer not found");

        const customer = profileData.customer as CustomerProfile;
        setProfile(customer);
        setCustomerId(customer.id);
        setInputId(customer.id);

        const defaultOrder =
          orderOverride ??
          customer.orders[0]?.id ??
          "";
        setOrderId(defaultOrder);

        const sessionRes = await fetch("/api/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ customerId: customer.id, orderId: defaultOrder || undefined }),
        });
        const sessionData = await sessionRes.json();
        if (!sessionRes.ok) throw new Error(sessionData.error);

        setSessionId(sessionData.sessionId);
        setDemoMode(Boolean(sessionData.demoMode && sessionData.verificationSkipped));
        setIsAuthenticated(true);

        const greeting = sessionData.verificationSkipped
          ? `Demo mode — I've confirmed order **${defaultOrder}** for ${customer.fullName}. What's the issue with your purchase?`
          : `Hi! I'm Alex. Just to confirm — am I speaking with ${customer.fullName}?`;

        addMessage({
          id: crypto.randomUUID(),
          role: "assistant",
          content: greeting,
          timestamp: new Date().toISOString(),
        });
      } catch (error) {
        setInitError(error instanceof Error ? error.message : "Initialization failed");
        setIsAuthenticated(false);
      } finally {
        setIsInitializing(false);
      }
    },
    [inputId, reset, setCustomerId, setOrderId, setSessionId, addMessage]
  );

  useEffect(() => {
    const cid = searchParams.get("customerId");
    if (cid && !autoInitRef.current && !isAuthenticated) {
      autoInitRef.current = true;
      void initializeSession(cid);
    }
  }, [searchParams, initializeSession, isAuthenticated]);

  async function sendMessage() {
    const content = draft.trim();
    if (!content || !sessionId || !isAuthenticated) return;

    setDraft("");
    addMessage({
      id: crypto.randomUUID(),
      role: "user",
      content,
      timestamp: new Date().toISOString(),
    });
    setProcessing(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, customerId, orderId, message: content }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      addMessage({
        id: crypto.randomUUID(),
        role: "assistant",
        content: data.response,
        timestamp: new Date().toISOString(),
        decision: data.decision ?? undefined,
        rulesTriggered: data.rulesTriggered,
        confidence: data.confidence,
        reason: data.reason ?? data.response,
      });
      if (data.decision) setFinalDecision(data.decision);
      if (data.confirmedOrderId) setOrderId(data.confirmedOrderId);
    } catch (error) {
      addMessage({
        id: crypto.randomUUID(),
        role: "system",
        content: `Error: ${error instanceof Error ? error.message : "Unknown error"}`,
        timestamp: new Date().toISOString(),
      });
    } finally {
      setProcessing(false);
    }
  }

  function handleScenarioSelect(customerId: string, orderId: string | null) {
    void initializeSession(customerId, orderId);
  }

  const displayMessages = messages.filter((m) => m.role !== "system");

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col overflow-hidden">
      <div className="shrink-0 border-b border-border px-6 py-4">
        <PageHeader
          title="Customer Portal"
          description="AI agent workspace — profile, chat, and live reasoning trace"
        />
        {profile && DEMO_HINTS[profile.id] && (
          <p className="mt-2 text-xs text-muted-foreground">
            Demo scenario: <span className="text-foreground">{DEMO_HINTS[profile.id]}</span>
          </p>
        )}
      </div>

      <div className="scroll-area-y min-h-0 flex-1">
        <div className="flex flex-col gap-4 p-5 pb-8 lg:gap-5 lg:p-6">
        {/* Top row: CRM scenarios */}
        <PortalScenarioPicker
          selectedCustomerId={isAuthenticated ? customerId : null}
          onSelect={handleScenarioSelect}
          disabled={isInitializing || isProcessing}
          orientation="horizontal"
        />

        {/* Compact session context */}
        {isAuthenticated && profile ? (
          <Card className="shrink-0">
            <CardContent className="flex flex-wrap items-center gap-x-6 gap-y-3 py-3">
              <div className="min-w-[140px]">
                <p className="text-sm font-medium">{profile.fullName}</p>
                <p className="text-xs text-muted-foreground">{profile.email}</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {demoMode && (
                  <Badge variant="info" title="DEMO_SKIP_VERIFICATION=true">
                    Demo mode
                  </Badge>
                )}
                {profile.vipStatus && <Badge variant="warning">VIP</Badge>}
                {profile.fraudFlag && <Badge variant="destructive">Fraud Flag</Badge>}
              </div>
              <div className="flex items-center gap-2 text-sm">
                <span className="text-muted-foreground">Order</span>
                <Input
                  value={orderId}
                  onChange={(e) => setOrderId(e.target.value)}
                  className="h-8 w-[130px] font-telemetry text-xs"
                />
              </div>
              <div className="text-sm">
                <span className="text-muted-foreground">Spend </span>
                <span className="font-telemetry font-medium">
                  ${profile.lifetimeSpend.toLocaleString()}
                </span>
              </div>
              {profile.refundHistory?.length > 0 && (
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <History className="h-3.5 w-3.5" />
                  {profile.refundHistory.length} prior refund
                  {profile.refundHistory.length !== 1 ? "s" : ""}
                </div>
              )}
            </CardContent>
          </Card>
        ) : (
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <Input
              placeholder="Or enter Customer ID (CUST-001)"
              value={inputId}
              onChange={(e) => setInputId(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && initializeSession()}
              className="h-9 max-w-xs"
            />
            <Button onClick={() => initializeSession()} disabled={isInitializing} size="sm">
              {isInitializing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Starting…
                </>
              ) : (
                "Start Session"
              )}
            </Button>
            {initError && <p className="text-xs text-danger">{initError}</p>}
          </div>
        )}

        {/* Bottom row: Chat + Agent Reasoning side by side */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-5">
          <Card className="flex min-h-[480px] min-w-0 flex-col overflow-hidden">
            <CardHeader className="shrink-0 border-b border-border py-4">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm">Refund Assistant</CardTitle>
              {liveStatus === "human_controlled" && (
                <Badge variant="info" className="gap-1">
                  <Headset className="h-3 w-3" /> Human agent connected
                </Badge>
              )}
              {liveStatus === "requires_human" && (
                <Badge variant="warning">Escalated to human review</Badge>
              )}
            </div>
          </CardHeader>

          <ScrollArea className="flex-1" viewportClassName="p-6 lg:p-8">
            {!isAuthenticated && displayMessages.length === 0 ? (
              <div className="flex min-h-[200px] flex-col items-center justify-center py-8 text-center">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-background">
                  <Shield className="h-6 w-6 text-info" />
                </div>
                <h2 className="mb-2 text-base font-semibold">Refund Support</h2>
                <p className="max-w-sm text-sm text-muted-foreground">
                  Pick a CRM scenario above or enter a customer ID to begin.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {displayMessages.map((msg) => (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                  >
                    <div
                      className={`flex gap-3 ${
                        msg.role === "user" ? "justify-end" : "justify-start"
                      }`}
                    >
                      {msg.role === "assistant" && (
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-background">
                          <Bot className="h-4 w-4 text-muted-foreground" />
                        </div>
                      )}
                      {msg.role === "agent" && (
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-info/30 bg-info/10">
                          <Headset className="h-4 w-4 text-info" />
                        </div>
                      )}
                      <div className={getMessageBubbleClasses(msg.role, msg.decision)}>
                        {msg.role === "agent" && (
                          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-info">
                            Human Agent
                          </p>
                        )}
                        <p className="whitespace-pre-wrap text-sm">{msg.content}</p>
                      </div>
                      {msg.role === "user" && (
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-background">
                          <User className="h-4 w-4 text-muted-foreground" />
                        </div>
                      )}
                    </div>
                    {msg.decision && (
                      <div className={msg.role === "user" ? "mt-3" : "ml-11 mt-3"}>
                        <DecisionCard
                          decision={msg.decision}
                          reason={msg.reason}
                          rulesTriggered={msg.rulesTriggered}
                          confidence={msg.confidence}
                        />
                      </div>
                    )}
                  </motion.div>
                ))}
                {isProcessing && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Agent is reasoning...
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            )}
          </ScrollArea>

          <div className="border-t border-border px-5 py-4">
            <div className="flex items-center gap-3">
              <VoiceButton
                sessionId={sessionId}
                customerId={customerId}
                orderId={orderId}
                disabled={!isAuthenticated || isProcessing}
              />
              <div className="relative min-w-0 flex-1">
                <Input
                  disabled={!isAuthenticated || isProcessing}
                  placeholder={
                    isAuthenticated
                      ? "Describe your refund request..."
                      : "Initialize a session to begin"
                  }
                  className="h-11 pr-12"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && sendMessage()}
                />
                <Button
                  disabled={!isAuthenticated || isProcessing || !draft.trim()}
                  onClick={sendMessage}
                  size="icon"
                  className="absolute right-1 top-1 h-9 w-9"
                >
                  <Send className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
            <p className="mt-2.5 flex items-center gap-1.5 text-xs text-muted-foreground">
              <Mic className="h-3.5 w-3.5 shrink-0" />
              Hold the microphone to speak — release to send. Voice is transcribed by the refund
              agent.
            </p>
          </div>
          </Card>

          <div className="flex min-h-[480px] min-w-0 flex-col">
            <AgentReasoningPanel />
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}
