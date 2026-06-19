import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  const [total, vip, fraud, spendAgg] = await Promise.all([
    prisma.customer.count(),
    prisma.customer.count({ where: { vipStatus: true } }),
    prisma.customer.count({ where: { fraudFlag: true } }),
    prisma.customer.aggregate({ _avg: { lifetimeSpend: true }, _sum: { lifetimeSpend: true } }),
  ]);

  return NextResponse.json({
    total,
    vip,
    fraud,
    avgLifetimeSpend: Math.round(spendAgg._avg.lifetimeSpend ?? 0),
    totalLifetimeSpend: Math.round(spendAgg._sum.lifetimeSpend ?? 0),
  });
}
