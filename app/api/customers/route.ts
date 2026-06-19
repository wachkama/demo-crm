import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const search = searchParams.get("search")?.toLowerCase() ?? "";
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
  const limit = Math.min(50, Math.max(1, parseInt(searchParams.get("limit") ?? "25", 10)));
  const sortBy = searchParams.get("sortBy") ?? "id";
  const sortDir = searchParams.get("sortDir") === "desc" ? "desc" : "asc";
  const vipOnly = searchParams.get("vip") === "true";
  const fraudOnly = searchParams.get("fraud") === "true";

  const where = {
    ...(search
      ? {
          OR: [
            { id: { contains: search.toUpperCase() } },
            { fullName: { contains: search } },
            { email: { contains: search } },
          ],
        }
      : {}),
    ...(vipOnly ? { vipStatus: true } : {}),
    ...(fraudOnly ? { fraudFlag: true } : {}),
  };

  const orderBy =
    sortBy === "name"
      ? { fullName: sortDir as "asc" | "desc" }
      : sortBy === "spend"
        ? { lifetimeSpend: sortDir as "asc" | "desc" }
        : sortBy === "orders"
          ? { totalOrders: sortDir as "asc" | "desc" }
          : { id: sortDir as "asc" | "desc" };

  const [customers, total] = await Promise.all([
    prisma.customer.findMany({
      where,
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
      include: {
        _count: { select: { refundHistory: true, orders: true } },
      },
    }),
    prisma.customer.count({ where }),
  ]);

  return NextResponse.json({
    customers: customers.map((c) => ({
      id: c.id,
      fullName: c.fullName,
      email: c.email,
      vipStatus: c.vipStatus,
      fraudFlag: c.fraudFlag,
      lifetimeSpend: c.lifetimeSpend,
      totalOrders: c.totalOrders,
      accountAgeMonths: c.accountAgeMonths,
      refundCount: c._count.refundHistory,
      orderCount: c._count.orders,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
}
