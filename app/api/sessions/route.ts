import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isDemoSkipVerification } from "@/lib/config";

export async function POST(req: NextRequest) {
  try {
    const { customerId, orderId } = await req.json();

    if (!customerId) {
      return NextResponse.json({ error: "customerId required" }, { status: 400 });
    }

    const customer = await prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer) {
      return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    }

    let identityVerified = false;
    let confirmedOrderId: string | null = null;

    if (isDemoSkipVerification() && orderId) {
      const order = await prisma.order.findUnique({ where: { id: orderId } });
      if (order && order.customerId === customerId) {
        identityVerified = true;
        confirmedOrderId = order.id;
      }
    }

    const session = await prisma.refundSession.create({
      data: {
        customerId,
        status: "active",
        identityVerified,
        confirmedOrderId,
      },
    });

    return NextResponse.json({
      sessionId: session.id,
      customerId,
      verificationSkipped: identityVerified && confirmedOrderId !== null,
      confirmedOrderId,
      demoMode: isDemoSkipVerification(),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to create session" },
      { status: 500 }
    );
  }
}

export async function GET() {
  const sessions = await prisma.refundSession.findMany({
    include: { customer: true, _count: { select: { agentLogs: true, messages: true } } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return NextResponse.json({ sessions });
}
