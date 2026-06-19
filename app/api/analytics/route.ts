import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { startOfDay } from "date-fns";

export async function GET() {
  const today = startOfDay(new Date());

  const sessions = await prisma.refundSession.findMany({
    include: { customer: true },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  const todaySessions = sessions.filter((s) => s.createdAt >= today);
  const completed = sessions.filter((s) => s.decision);
  const approved = completed.filter((s) => s.decision === "approved").length;
  const denied = completed.filter((s) => s.decision === "denied").length;
  const manualReview = completed.filter((s) => s.decision === "manual_review").length;
  const total = completed.length || 1;

  const activeSessions = sessions.filter((s) => s.status === "active").length;

  const fraudCustomers = await prisma.customer.count({ where: { fraudFlag: true } });

  const avgResolutionMs =
    sessions.length > 0
      ? sessions.reduce((acc, s) => acc + (s.updatedAt.getTime() - s.createdAt.getTime()), 0) /
        sessions.length
      : 0;

  const trendByDay: Record<string, { approved: number; denied: number; manual_review: number }> =
    {};
  for (const s of sessions) {
    const day = s.createdAt.toISOString().slice(0, 10);
    if (!trendByDay[day]) trendByDay[day] = { approved: 0, denied: 0, manual_review: 0 };
    if (s.decision === "approved") trendByDay[day].approved++;
    else if (s.decision === "denied") trendByDay[day].denied++;
    else if (s.decision === "manual_review") trendByDay[day].manual_review++;
  }

  const trend = Object.entries(trendByDay)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-7)
    .map(([date, counts]) => ({ date, ...counts }));

  return NextResponse.json({
    kpis: {
      requestsToday: todaySessions.length,
      activeSessions,
      approvalRate: Math.round((approved / total) * 100),
      denialRate: Math.round((denied / total) * 100),
      manualReviewRate: Math.round((manualReview / total) * 100),
      successRate: Math.round((approved / total) * 100),
      fraudFlagged: fraudCustomers,
      avgResolutionSeconds: Math.round(avgResolutionMs / 1000),
    },
    distribution: {
      approved,
      denied,
      manual_review: manualReview,
    },
    trend,
    recentSessions: sessions.slice(0, 10).map((s) => ({
      id: s.id,
      customerId: s.customerId,
      customerName: s.customer.fullName,
      status: s.status,
      decision: s.decision,
      createdAt: s.createdAt.toISOString(),
    })),
  });
}
