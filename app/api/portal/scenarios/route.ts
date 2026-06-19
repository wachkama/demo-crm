import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  computeRiskScore,
  computeScenarioBadge,
  type ScenarioCustomerInput,
} from "@/lib/portal-scenarios";

type CustomerWithRelations = {
  id: string;
  fullName: string;
  email: string;
  vipStatus: boolean;
  fraudFlag: boolean;
  lifetimeSpend: number;
  orders: Array<{
    id: string;
    productName: string;
    category: string;
    orderValue: number;
    deliveredDate: Date | null;
    finalSale: boolean;
    opened: boolean;
  }>;
  refundHistory: Array<{ id: string }>;
};

function mapCustomerToScenario(c: CustomerWithRelations) {
  const order = c.orders[0] ?? null;
  const approvedRefundCount = c.refundHistory.length;
  const input: ScenarioCustomerInput = {
    id: c.id,
    fullName: c.fullName,
    email: c.email,
    vipStatus: c.vipStatus,
    fraudFlag: c.fraudFlag,
    lifetimeSpend: c.lifetimeSpend,
    approvedRefundCount,
    primaryOrder: order
      ? {
          id: order.id,
          productName: order.productName,
          category: order.category,
          orderValue: order.orderValue,
          deliveredDate: order.deliveredDate,
          finalSale: order.finalSale,
          opened: order.opened,
        }
      : null,
  };

  const badge = computeScenarioBadge(input, input.primaryOrder);
  const riskScore = computeRiskScore({
    fraudFlag: c.fraudFlag,
    vipStatus: c.vipStatus,
    approvedRefundCount,
  });

  return {
    customerId: c.id,
    fullName: c.fullName,
    email: c.email,
    vipStatus: c.vipStatus,
    fraudFlag: c.fraudFlag,
    lifetimeSpend: c.lifetimeSpend,
    riskScore,
    badge,
    orderId: order?.id ?? null,
    productName: order?.productName ?? null,
    orderValue: order?.orderValue ?? null,
    category: order?.category ?? null,
  };
}

const customerInclude = {
  orders: { orderBy: { orderDate: "desc" as const }, take: 1 },
  refundHistory: { where: { approved: true }, select: { id: true } },
};

export async function GET() {
  const [demoCustomers, qaCustomers] = await Promise.all([
    prisma.customer.findMany({
      where: {
        id: { startsWith: "CUST-" },
        NOT: { id: { startsWith: "CUST-QA" } },
      },
      orderBy: { id: "asc" },
      take: 15,
      include: customerInclude,
    }),
    prisma.customer.findMany({
      where: { id: { startsWith: "CUST-QA" } },
      orderBy: { id: "asc" },
      include: customerInclude,
    }),
  ]);

  const demo = demoCustomers.map(mapCustomerToScenario);
  const qa = qaCustomers.map(mapCustomerToScenario);

  return NextResponse.json({
    demo,
    qa,
    /** @deprecated use demo + qa */
    scenarios: demo,
    total: demo.length + qa.length,
  });
}
