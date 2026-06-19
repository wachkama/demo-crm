"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, XCircle, AlertTriangle, FileText, ExternalLink } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { FadeIn } from "@/components/shared/motion";
import type { RuleStatus } from "@/lib/policy/rules";

interface RuleData {
  id: string;
  number: number;
  title: string;
  description: string;
  status: RuleStatus;
  triggeredCount: number;
  lastTriggered: string | null;
}

interface PolicyMeta {
  ruleCount: number;
  refundWindowDays: number;
  restockingFeePercent: number;
  documentPath: string;
  authoritativeEngine: string;
}

function StatusIcon({ status }: { status: RuleStatus }) {
  if (status === "fail") return <XCircle className="h-4 w-4 text-danger" />;
  if (status === "manual_review") return <AlertTriangle className="h-4 w-4 text-warning" />;
  return <CheckCircle2 className="h-4 w-4 text-success" />;
}

function statusBadge(status: RuleStatus) {
  if (status === "fail") return "destructive" as const;
  if (status === "manual_review") return "warning" as const;
  return "success" as const;
}

function statusLabel(status: RuleStatus) {
  if (status === "fail") return "FAIL";
  if (status === "manual_review") return "MANUAL REVIEW";
  return "PASS";
}

export function PolicyDashboard() {
  const [rules, setRules] = useState<RuleData[]>([]);
  const [document, setDocument] = useState("");
  const [meta, setMeta] = useState<PolicyMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [showDocument, setShowDocument] = useState(false);

  useEffect(() => {
    fetch("/api/policy")
      .then((r) => r.json())
      .then((d) => {
        setRules(d.rules ?? []);
        setDocument(d.document ?? "");
        setMeta(d.meta ?? null);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="p-6">
      <PageHeader
        title="Policy Engine"
        description="Deterministic refund rules — LLM cannot override"
      />

      {meta && (
        <div className="mb-6 flex flex-wrap items-center gap-2">
          <Badge variant="outline">{meta.ruleCount} rules</Badge>
          <Badge variant="outline">{meta.refundWindowDays}-day window</Badge>
          <Badge variant="outline">{meta.restockingFeePercent}% electronics restocking</Badge>
          <Badge variant="secondary" className="font-telemetry text-[10px]">
            Engine: {meta.authoritativeEngine}
          </Badge>
        </div>
      )}

      <Card className="mb-6">
        <CardHeader className="flex flex-row items-center justify-between gap-4 pb-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <FileText className="h-4 w-4 text-info" />
            Official Policy Document
          </CardTitle>
          <button
            type="button"
            onClick={() => setShowDocument((v) => !v)}
            className="text-xs font-medium text-primary hover:underline"
          >
            {showDocument ? "Hide" : "View"} markdown
          </button>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Same source loaded by the agent via{" "}
            <code className="rounded bg-secondary px-1 py-0.5 font-telemetry text-[10px]">
              loadRefundPolicy
            </code>{" "}
            — {meta?.documentPath ?? "docs/refund-policy.md"}
          </p>
          {showDocument && (
            <pre className="max-h-[min(420px,50vh)] overflow-auto rounded-lg border border-border bg-background p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap">
              {loading ? "Loading…" : document || "Policy document unavailable."}
            </pre>
          )}
          <Link
            href="/api/policy"
            target="_blank"
            className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
          >
            Policy API (JSON)
            <ExternalLink className="h-3 w-3" />
          </Link>
        </CardContent>
      </Card>

      {loading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {rules.map((rule, i) => (
            <FadeIn key={rule.id} delay={i * 0.03}>
              <Card className="transition-colors hover:shadow-[var(--shadow-card-hover)]">
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2">
                      <StatusIcon status={rule.status} />
                      <CardTitle className="text-sm">Rule {rule.number}</CardTitle>
                    </div>
                    <Badge variant={statusBadge(rule.status)}>{statusLabel(rule.status)}</Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="mb-2 text-sm font-medium">{rule.title}</p>
                  <p className="mb-3 text-xs text-muted-foreground">{rule.description}</p>
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>Triggered: {rule.triggeredCount}x</span>
                    {rule.lastTriggered && (
                      <span suppressHydrationWarning>
                        {new Date(rule.lastTriggered).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                </CardContent>
              </Card>
            </FadeIn>
          ))}
        </div>
      )}
    </div>
  );
}
