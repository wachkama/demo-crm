"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldAlert, TrendingUp, AlertTriangle } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AnimatedCounter, FadeIn } from "@/components/shared/motion";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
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
  LineChart,
  Line,
} from "recharts";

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

interface CustomerRow {
  id: string;
  fullName: string;
  email: string;
  vipStatus: boolean;
  fraudFlag: boolean;
  lifetimeSpend: number;
  totalOrders: number;
}

import {
  CHART_COLORS,
  CHART_GRID_STROKE,
  CHART_TICK_FILL,
  CHART_TOOLTIP_STYLE,
} from "@/lib/chart-theme";
import { AdminLiveTracePanel } from "@/components/admin/AdminLiveTracePanel";

export function AdminDashboard() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const [analyticsRes, customersRes] = await Promise.all([
          fetch("/api/analytics"),
          fetch("/api/customers"),
        ]);
        setData(await analyticsRes.json());
        const custData = await customersRes.json();
        setCustomers(custData.customers ?? []);
      } catch {
        /* ignore */
      } finally {
        setLoading(false);
      }
    };
    load();
    const interval = setInterval(load, 15000);
    return () => clearInterval(interval);
  }, []);

  const pieData = data
    ? [
        { name: "Approved", value: data.distribution.approved, fill: CHART_COLORS.success },
        { name: "Denied", value: data.distribution.denied, fill: CHART_COLORS.danger },
        {
          name: "Manual Review",
          value: data.distribution.manual_review,
          fill: CHART_COLORS.warning,
        },
      ].filter((d) => d.value > 0)
    : [];

  return (
    <div className="p-6">
      <PageHeader
        title="Admin Console"
        description="Refunds analytics, fraud monitoring, and live agent reasoning traces"
      />

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28 rounded-xl" />
            ))
          : [
              { label: "Requests Today", value: data?.kpis.requestsToday ?? 0 },
              { label: "Approval Rate", value: data?.kpis.approvalRate ?? 0, suffix: "%" },
              { label: "Denial Rate", value: data?.kpis.denialRate ?? 0, suffix: "%" },
              { label: "Manual Reviews", value: data?.kpis.manualReviewRate ?? 0, suffix: "%" },
            ].map((kpi, i) => (
              <FadeIn key={kpi.label} delay={i * 0.04}>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">
                      {kpi.label}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-2xl font-semibold">
                      <AnimatedCounter value={kpi.value} />
                      {kpi.suffix ?? ""}
                    </p>
                  </CardContent>
                </Card>
              </FadeIn>
            ))}
      </div>

      <div className="mt-6 grid gap-6 sm:grid-cols-3">
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))
        ) : (
          <>
            <FadeIn delay={0.15}>
              <Card className="border-danger/30">
                <CardHeader className="flex flex-row items-center gap-2 pb-2">
                  <ShieldAlert className="h-4 w-4 text-danger" />
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Fraud-Flagged Accounts
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-semibold text-danger">
                    <AnimatedCounter value={data?.kpis.fraudFlagged ?? 0} />
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">Auto-denied per Rule 6</p>
                </CardContent>
              </Card>
            </FadeIn>
            <FadeIn delay={0.18}>
              <Card>
                <CardHeader className="flex flex-row items-center gap-2 pb-2">
                  <TrendingUp className="h-4 w-4 text-success" />
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Avg Resolution Time
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-semibold">
                    <AnimatedCounter value={data?.kpis.avgResolutionSeconds ?? 0} />
                    <span className="text-base text-muted-foreground">s</span>
                  </p>
                </CardContent>
              </Card>
            </FadeIn>
            <FadeIn delay={0.21}>
              <Card>
                <CardHeader className="flex flex-row items-center gap-2 pb-2">
                  <AlertTriangle className="h-4 w-4 text-warning" />
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Active Sessions
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-semibold">
                    <AnimatedCounter value={data?.kpis.activeSessions ?? 0} />
                  </p>
                  <Badge variant="live" className="mt-2">
                    Real-time
                  </Badge>
                </CardContent>
              </Card>
            </FadeIn>
          </>
        )}
      </div>

      <AdminLiveTracePanel />

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Refund Trends</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-[260px] rounded-lg" />
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <AreaChart data={data?.trend ?? []}>
                  <CartesianGrid stroke={CHART_GRID_STROKE} strokeDasharray="3 3" />
                  <XAxis
                    dataKey="date"
                    tick={{ fill: CHART_TICK_FILL, fontSize: 11 }}
                    tickFormatter={(v) => v.slice(5)}
                  />
                  <YAxis tick={{ fill: CHART_TICK_FILL, fontSize: 11 }} />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Area
                    type="monotone"
                    dataKey="approved"
                    stackId="1"
                    stroke={CHART_COLORS.success}
                    fill={CHART_COLORS.success}
                    fillOpacity={0.12}
                  />
                  <Area
                    type="monotone"
                    dataKey="denied"
                    stackId="1"
                    stroke={CHART_COLORS.danger}
                    fill={CHART_COLORS.danger}
                    fillOpacity={0.12}
                  />
                  <Area
                    type="monotone"
                    dataKey="manual_review"
                    stackId="1"
                    stroke={CHART_COLORS.warning}
                    fill={CHART_COLORS.warning}
                    fillOpacity={0.12}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Decision Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-[260px] rounded-lg" />
            ) : pieData.length > 0 ? (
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
                    {pieData.map((entry, i) => (
                      <Cell key={i} fill={entry.fill} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="py-16 text-center text-sm text-muted-foreground">No data yet</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Policy Violations Over Time</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-[200px] rounded-lg" />
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={data?.trend ?? []}>
                <CartesianGrid stroke={CHART_GRID_STROKE} strokeDasharray="3 3" />
                <XAxis
                  dataKey="date"
                  tick={{ fill: CHART_TICK_FILL, fontSize: 11 }}
                  tickFormatter={(v) => v.slice(5)}
                />
                <YAxis tick={{ fill: CHART_TICK_FILL, fontSize: 11 }} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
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
          )}
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Customers</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="space-y-2 p-6">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-10 rounded-lg" />
              ))}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Customer</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Spend</TableHead>
                  <TableHead>Orders</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {customers.slice(0, 10).map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>
                      <Link
                        href={`/portal?customerId=${c.id}`}
                        className="font-medium hover:underline"
                      >
                        {c.fullName}
                      </Link>
                      <p className="font-telemetry text-xs text-muted-foreground">{c.id}</p>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{c.email}</TableCell>
                    <TableCell className="font-telemetry">
                      ${c.lifetimeSpend.toLocaleString()}
                    </TableCell>
                    <TableCell>{c.totalOrders}</TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        {c.vipStatus && <Badge variant="warning">VIP</Badge>}
                        {c.fraudFlag && <Badge variant="destructive">Fraud</Badge>}
                        {!c.vipStatus && !c.fraudFlag && (
                          <Badge variant="outline">Standard</Badge>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
