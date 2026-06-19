"use client";

import { useEffect, useState } from "react";
import { ShieldAlert, TrendingUp, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AnimatedCounter, FadeIn } from "@/components/shared/motion";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  CHART_COLORS,
  CHART_GRID_STROKE,
  CHART_TICK_FILL,
  CHART_TOOLTIP_STYLE,
} from "@/lib/chart-theme";

interface AnalyticsData {
  kpis: {
    requestsToday: number;
    approvalRate: number;
    denialRate: number;
    manualReviewRate: number;
    fraudFlagged: number;
    avgResolutionSeconds: number;
    activeSessions: number;
  };
  distribution: { approved: number; denied: number; manual_review: number };
  trend: { date: string; approved: number; denied: number; manual_review: number }[];
}

const tooltipStyle = CHART_TOOLTIP_STYLE;

const PIE_COLORS = [CHART_COLORS.success, CHART_COLORS.danger, CHART_COLORS.warning];

export function AdminAnalyticsDashboard() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = () =>
      fetch("/api/analytics")
        .then((r) => r.json())
        .then(setData)
        .catch(() => {});
    load();
    const interval = setInterval(load, 15000);
    return () => clearInterval(interval);
  }, []);

  const barData = data
    ? [
        { name: "Approved", value: data.distribution.approved, fill: CHART_COLORS.success },
        { name: "Denied", value: data.distribution.denied, fill: CHART_COLORS.danger },
        {
          name: "Manual Review",
          value: data.distribution.manual_review,
          fill: CHART_COLORS.warning,
        },
      ]
    : [];

  const pieData = barData.filter((d) => d.value > 0);

  return (
    <div className="h-full overflow-y-auto p-6">
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Refund Requests Today", value: data?.kpis.requestsToday ?? 0 },
              { label: "Approval Rate", value: data?.kpis.approvalRate ?? 0, suffix: "%" },
              { label: "Denial Rate", value: data?.kpis.denialRate ?? 0, suffix: "%" },
              { label: "Manual Reviews", value: data?.kpis.manualReviewRate ?? 0, suffix: "%" },
            ].map((kpi, i) => (
              <FadeIn key={kpi.label} delay={i * 0.04}>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-normal text-muted">{kpi.label}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="font-telemetry text-2xl font-semibold">
                      <AnimatedCounter value={kpi.value} />
                      {kpi.suffix ?? ""}
                    </p>
                  </CardContent>
                </Card>
              </FadeIn>
            ))}
          </div>

          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <FadeIn delay={0.15}>
              <Card className="border-danger/20">
                <CardHeader className="pb-2">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-danger" />
                    <CardTitle className="text-xs font-normal text-muted">
                      Fraud-Flagged Accounts
                    </CardTitle>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="font-telemetry text-2xl font-semibold text-danger">
                    <AnimatedCounter value={data?.kpis.fraudFlagged ?? 0} />
                  </p>
                  <p className="mt-1 text-[11px] text-muted">
                    Auto-denied per Rule 6
                  </p>
                </CardContent>
              </Card>
            </FadeIn>
            <FadeIn delay={0.18}>
              <Card>
                <CardHeader className="pb-2">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-success" />
                    <CardTitle className="text-xs font-normal text-muted">
                      Avg Resolution Time
                    </CardTitle>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="font-telemetry text-2xl font-semibold">
                    <AnimatedCounter value={data?.kpis.avgResolutionSeconds ?? 0} />
                    <span className="text-base text-muted">s</span>
                  </p>
                </CardContent>
              </Card>
            </FadeIn>
            <FadeIn delay={0.21}>
              <Card>
                <CardHeader className="pb-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-warning" />
                    <CardTitle className="text-xs font-normal text-muted">
                      Active Sessions
                    </CardTitle>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="font-telemetry text-2xl font-semibold">
                    <AnimatedCounter value={data?.kpis.activeSessions ?? 0} />
                  </p>
                  <Badge variant="live" className="mt-2 text-[10px]">
                    Real-time
                  </Badge>
                </CardContent>
              </Card>
            </FadeIn>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <FadeIn delay={0.25}>
              <Card>
                <CardHeader>
                  <CardTitle>Refund Trends</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={260}>
                    <AreaChart data={data?.trend ?? []}>
                      <CartesianGrid stroke={CHART_GRID_STROKE} strokeDasharray="3 3" />
                      <XAxis
                        dataKey="date"
                        tick={{ fill: CHART_TICK_FILL, fontSize: 11 }}
                        tickFormatter={(v) => v.slice(5)}
                      />
                      <YAxis tick={{ fill: CHART_TICK_FILL, fontSize: 11 }} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Area
                        type="monotone"
                        dataKey="approved"
                        stackId="1"
                        stroke={CHART_COLORS.success}
                        fill={CHART_COLORS.success}
                        fillOpacity={0.15}
                      />
                      <Area
                        type="monotone"
                        dataKey="denied"
                        stackId="1"
                        stroke={CHART_COLORS.danger}
                        fill={CHART_COLORS.danger}
                        fillOpacity={0.15}
                      />
                      <Area
                        type="monotone"
                        dataKey="manual_review"
                        stackId="1"
                        stroke={CHART_COLORS.warning}
                        fill={CHART_COLORS.warning}
                        fillOpacity={0.15}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </FadeIn>

            <FadeIn delay={0.28}>
              <Card>
                <CardHeader>
                  <CardTitle>Decision Distribution</CardTitle>
                </CardHeader>
                <CardContent>
                  {pieData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={260}>
                      <PieChart>
                        <Pie
                          data={pieData}
                          cx="50%"
                          cy="50%"
                          innerRadius={55}
                          outerRadius={85}
                          paddingAngle={2}
                          dataKey="value"
                        >
                          {pieData.map((_, i) => (
                            <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={tooltipStyle} />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : (
                    <p className="py-16 text-center text-xs text-muted">No data yet</p>
                  )}
                </CardContent>
              </Card>
            </FadeIn>
          </div>

          <FadeIn delay={0.32}>
            <Card className="mt-4">
              <CardHeader>
                <CardTitle>Policy Violations Over Time</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={200}>
                  <LineChart data={data?.trend ?? []}>
                    <CartesianGrid stroke={CHART_GRID_STROKE} strokeDasharray="3 3" />
                    <XAxis
                      dataKey="date"
                      tick={{ fill: CHART_TICK_FILL, fontSize: 11 }}
                      tickFormatter={(v) => v.slice(5)}
                    />
                    <YAxis tick={{ fill: CHART_TICK_FILL, fontSize: 11 }} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Line
                      type="monotone"
                      dataKey="denied"
                      name="Policy Violations"
                      stroke={CHART_COLORS.danger}
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="manual_review"
                      name="Manual Review"
                      stroke={CHART_COLORS.warning}
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </FadeIn>
        </>
      )}
    </div>
  );
}
