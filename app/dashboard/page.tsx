"use client";

import { useEffect, useState } from "react";
import { Activity, ArrowUpRight, Users, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { FadeIn, AnimatedCounter } from "@/components/shared/motion";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface AnalyticsData {
  kpis: {
    requestsToday: number;
    approvalRate: number;
    denialRate: number;
    fraudFlagged: number;
    activeSessions: number;
  };
  recentSessions: {
    id: string;
    customerName: string;
    decision: string | null;
    status: string;
  }[];
}

export default function DashboardPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/analytics")
      .then((r) => r.json())
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const kpis = [
    { label: "Requests Today", value: data?.kpis.requestsToday ?? 0, icon: Activity },
    { label: "Approval Rate", value: data?.kpis.approvalRate ?? 0, suffix: "%", icon: ArrowUpRight },
    { label: "Active Sessions", value: data?.kpis.activeSessions ?? 0, icon: Users },
    { label: "Fraud Flagged", value: data?.kpis.fraudFlagged ?? 0, icon: ShieldAlert, danger: true },
  ];

  const kpiStyles = [
    { box: "materio-icon-box-primary", icon: "text-primary" },
    { box: "materio-icon-box-success", icon: "text-success" },
    { box: "materio-icon-box-info", icon: "text-info" },
    { box: "materio-icon-box-danger", icon: "text-danger" },
  ];

  return (
    <div className="p-6">
      <PageHeader
        title="Dashboard"
        description="Overview of refund operations and AI agent activity"
        action={
          <Link href="/portal">
            <Button>New Refund Session</Button>
          </Link>
        }
      />

      <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-32 rounded-xl" />)
          : kpis.map((kpi, i) => {
              const style = kpiStyles[i];
              return (
              <FadeIn key={kpi.label} delay={i * 0.05}>
                <Card>
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-sm font-medium text-muted">{kpi.label}</p>
                        <p className={`mt-2 text-[28px] font-semibold leading-none ${kpi.danger ? "text-danger" : "text-foreground"}`}>
                          <AnimatedCounter value={kpi.value} />
                          {kpi.suffix ?? ""}
                        </p>
                      </div>
                      <div className={cn("h-11 w-11", style.box)}>
                        <kpi.icon className={cn("h-5 w-5", kpi.danger ? "text-danger" : style.icon)} />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </FadeIn>
            );
          })}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent Sessions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading ? (
              Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)
            ) : (data?.recentSessions ?? []).length === 0 ? (
              <p className="text-sm text-muted">No sessions yet. Start one in Customer Portal.</p>
            ) : (
              data?.recentSessions.slice(0, 5).map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-lg border border-border bg-secondary/40 px-4 py-3 transition-colors hover:bg-secondary"
                >
                  <div>
                    <p className="text-sm font-medium">{s.customerName}</p>
                    <p className="font-telemetry text-xs text-muted">{s.id.slice(0, 12)}…</p>
                  </div>
                  <Badge
                    variant={
                      s.decision === "approved"
                        ? "success"
                        : s.decision === "denied"
                          ? "destructive"
                          : "warning"
                    }
                  >
                    {s.decision ?? s.status}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {[
              { href: "/portal", label: "Customer Portal" },
              { href: "/ops", label: "Agent Operations" },
              { href: "/admin", label: "Admin Console" },
              { href: "/crm", label: "CRM Workspace" },
            ].map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="rounded-lg border border-border bg-card px-4 py-3 text-sm font-medium text-primary transition-all hover:border-primary/30 hover:bg-primary/5 hover:shadow-sm"
              >
                {link.label}
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
