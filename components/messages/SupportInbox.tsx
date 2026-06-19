"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { Send, User, Bot, Loader2, Sparkles, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { DecisionCard } from "@/components/messages/DecisionCard";
import { VoiceButton } from "@/components/voice/VoiceButton";
import { useAppStore } from "@/lib/store";
import { getMessageBubbleClasses } from "@/lib/trace-visual";
import { SCENARIO_COLORS } from "@/lib/trace-visual";

const SCENARIOS = [
  { label: "A", customerId: "CUST-001", orderId: "ORD-001", hint: "Valid refund" },
  { label: "B", customerId: "CUST-002", orderId: "ORD-002", hint: "60-day late" },
  { label: "C", customerId: "CUST-003", orderId: "ORD-003", hint: "Opened electronics" },
  { label: "D", customerId: "CUST-004", orderId: "ORD-004", hint: "Damaged electronics" },
  { label: "E", customerId: "CUST-005", orderId: "ORD-005", hint: "Fraud flagged" },
  { label: "F", customerId: "CUST-006", orderId: "ORD-006", hint: "VIP exception" },
];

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

export function SupportInbox() {
  const [inputId, setInputId] = useState("CUST-001");
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [initError, setInitError] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState(false);
  const [draft, setDraft] = useState("");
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

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isProcessing]);

  const initializeSession = useCallback(async (idOverride?: string) => {
    const id = (idOverride ?? inputId).trim().toUpperCase();
    if (!id) return;
    setIsInitializing(true);
    setInitError(null);
    reset();

    try {
      const profileRes = await fetch(`/api/customers/${id}`);
      const profileData = await profileRes.json();
      if (!profileRes.ok) throw new Error(profileData.error ?? "Customer not found");

      const customer = profileData.customer as CustomerProfile;
      setProfile(customer);
      setCustomerId(customer.id);
      setInputId(customer.id);

      const defaultOrder =
        SCENARIOS.find((s) => s.customerId === customer.id)?.orderId ??
        customer.orders[0]?.id ??
        "";
      setOrderId(defaultOrder);

      const sessionRes = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerId: customer.id }),
      });
      const sessionData = await sessionRes.json();
      if (!sessionRes.ok) throw new Error(sessionData.error);

      setSessionId(sessionData.sessionId);
      setIsAuthenticated(true);
      addMessage({
        id: crypto.randomUUID(),
        role: "assistant",
        content:
          "Hello! I'm your refund compliance assistant. Please describe your return request including the order details.",
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      setInitError(error instanceof Error ? error.message : "Initialization failed");
      setIsAuthenticated(false);
    } finally {
      setIsInitializing(false);
    }
  }, [inputId, reset, setCustomerId, setOrderId, setSessionId, addMessage]);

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
        decision: data.decision,
        rulesTriggered: data.rulesTriggered,
        confidence: data.confidence,
        reason: data.response,
      });
      setFinalDecision(data.decision);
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

  function applyScenario(s: (typeof SCENARIOS)[0]) {
    setInputId(s.customerId);
    setIsAuthenticated(false);
    setProfile(null);
    reset();
  }

  const displayMessages = messages.filter((m) => m.role !== "system");

  return (
    <div className="flex h-full">
      {/* Profile Sidebar */}
      <aside className="hidden w-72 shrink-0 flex-col border-r border-border bg-card lg:flex">
        <div className="border-b border-border p-4">
          <h2 className="font-ui text-sm font-semibold">Customer Profile</h2>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          <div className="mb-4 flex flex-wrap gap-1">
            {SCENARIOS.map((s) => (
              <button
                key={s.label}
                title={s.hint}
                onClick={() => applyScenario(s)}
                className={`rounded px-2 py-0.5 font-telemetry text-[10px] ${SCENARIO_COLORS[s.label]}`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {!isAuthenticated ? (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs">Start Session</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <Input
                  placeholder="CUST-001"
                  value={inputId}
                  onChange={(e) => setInputId(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && initializeSession()}
                />
                {initError && (
                  <p className="text-xs text-danger">{initError}</p>
                )}
                <Button
                  className="w-full"
                  size="sm"
                  onClick={() => initializeSession()}
                  disabled={isInitializing}
                >
                  {isInitializing ? (
                    <>
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Loading...
                    </>
                  ) : (
                    "Initialize"
                  )}
                </Button>
              </CardContent>
            </Card>
          ) : profile ? (
            <div className="space-y-4 animate-fadeIn">
              <div>
                <p className="font-ui text-sm font-medium">{profile.fullName}</p>
                <p className="text-xs text-muted">{profile.email}</p>
              </div>
              <div className="flex flex-wrap gap-1">
                {profile.vipStatus && <Badge variant="warning">VIP</Badge>}
                {profile.fraudFlag && <Badge variant="destructive">Fraud Flag</Badge>}
              </div>
              <Separator />
              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted">Customer ID</span>
                  <span className="font-telemetry">{profile.id}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Total Spend</span>
                  <span className="font-telemetry">
                    ${profile.lifetimeSpend.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Orders</span>
                  <span className="font-telemetry">{profile.totalOrders}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Account Age</span>
                  <span>{profile.accountAgeMonths} mo</span>
                </div>
              </div>
              <Separator />
              <div>
                <label className="mb-1 block text-[11px] text-muted">Order ID</label>
                <Input
                  value={orderId}
                  onChange={(e) => setOrderId(e.target.value)}
                  className="h-8 font-telemetry text-xs"
                />
              </div>
              {profile.refundHistory?.length > 0 && (
                <>
                  <Separator />
                  <div>
                    <p className="mb-2 text-[11px] text-muted">Refund History</p>
                    <div className="space-y-1">
                      {profile.refundHistory.slice(0, 3).map((r, i) => (
                        <div
                          key={i}
                          className="flex items-center justify-between rounded border border-border px-2 py-1 text-[11px]"
                        >
                          <span className="truncate">{r.reason}</span>
                          <Badge variant={r.approved ? "success" : "destructive"}>
                            {r.approved ? "OK" : "No"}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          ) : null}
        </div>
      </aside>

      {/* Chat Area */}
      <div className="flex min-w-0 flex-1 flex-col bg-background">
        <ScrollArea className="flex-1" viewportClassName="p-6">
          <div className="mx-auto max-w-2xl space-y-4">
            {!isAuthenticated && displayMessages.length === 0 ? (
              <div className="flex min-h-[60vh] flex-col items-center justify-center py-8 text-center">
                <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-card shadow-sm">
                  <Shield className="h-7 w-7 text-info" />
                </div>
                <h2 className="font-ui mb-2 text-xl font-semibold">Refund Support</h2>
                <p className="mb-8 max-w-md text-sm text-muted">
                  AI-powered refund assistance with instant policy decisions. Choose a demo
                  scenario or enter your customer ID to begin.
                </p>

                <div className="mb-8 grid w-full max-w-lg grid-cols-3 gap-2 sm:grid-cols-6">
                  {SCENARIOS.map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      title={s.hint}
                      onClick={() => applyScenario(s)}
                      className={`rounded-lg border px-3 py-2 font-telemetry text-sm font-semibold transition-all hover:scale-105 ${SCENARIO_COLORS[s.label]}`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                <Card className="w-full max-w-sm text-left">
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center gap-2 text-sm">
                      <Sparkles className="h-4 w-4 text-info" />
                      Start Session
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <Input
                      placeholder="Enter Customer ID (e.g. CUST-001)"
                      value={inputId}
                      onChange={(e) => setInputId(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && initializeSession()}
                    />
                    {initError && <p className="text-xs text-danger">{initError}</p>}
                    <Button
                      className="w-full"
                      onClick={() => initializeSession()}
                      disabled={isInitializing}
                    >
                      {isInitializing ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Verifying...
                        </>
                      ) : (
                        "Continue"
                      )}
                    </Button>
                  </CardContent>
                </Card>
              </div>
            ) : (
              displayMessages.map((msg) => (
              <div key={msg.id}>
                <div
                  className={`flex gap-3 ${
                    msg.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  {msg.role === "assistant" && (
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-card">
                      <Bot className="h-3.5 w-3.5 text-muted" />
                    </div>
                  )}
                  <div className={getMessageBubbleClasses(msg.role, msg.decision)}>
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  </div>
                  {msg.role === "user" && (
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-card">
                      <User className="h-3.5 w-3.5 text-muted" />
                    </div>
                  )}
                </div>
                {msg.decision && (
                  <div className={msg.role === "user" ? "" : "ml-10"}>
                    <DecisionCard
                      decision={msg.decision}
                      reason={msg.reason}
                      rulesTriggered={msg.rulesTriggered}
                      confidence={msg.confidence}
                    />
                  </div>
                )}
              </div>
            ))
            )}
            {isProcessing && (
              <div className="flex items-center gap-2 text-xs text-muted">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Agent is thinking...</span>
                <span className="flex gap-0.5">
                  <span className="animate-pulse">.</span>
                  <span className="animate-pulse" style={{ animationDelay: "0.2s" }}>.</span>
                  <span className="animate-pulse" style={{ animationDelay: "0.4s" }}>.</span>
                </span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        </ScrollArea>

        <div className="border-t border-border bg-card p-4">
          <div className="mx-auto flex max-w-2xl items-center gap-2">
            <VoiceButton
              sessionId={sessionId}
              customerId={customerId}
              orderId={orderId}
              disabled={!isAuthenticated || isProcessing}
            />
            <div className="relative flex-1">
              <Input
                disabled={!isAuthenticated || isProcessing}
                placeholder={
                  isAuthenticated
                    ? "Describe your refund request..."
                    : "Initialize a customer session to begin"
                }
                className="h-10 pr-12"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && sendMessage()}
              />
              <Button
                disabled={!isAuthenticated || isProcessing || !draft.trim()}
                onClick={sendMessage}
                size="icon"
                className="absolute right-1 top-1 h-8 w-8"
              >
                <Send className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
