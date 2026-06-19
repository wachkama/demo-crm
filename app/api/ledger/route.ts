import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { verifyLedgerChain } from "@/lib/ledger/refund-ledger";

export async function GET() {
  const [rows, chain] = await Promise.all([
    prisma.refundLedger.findMany({ orderBy: { id: "desc" }, take: 100 }),
    verifyLedgerChain(),
  ]);

  return NextResponse.json({
    chainValid: chain.valid,
    brokenAt: chain.brokenAt,
    count: chain.count,
    entries: rows.map((r) => ({
      id: r.id,
      sessionId: r.sessionId,
      customerId: r.customerId,
      orderId: r.orderId,
      amount: r.amount,
      decision: r.decision,
      rulesTriggered: JSON.parse(r.rulesTriggered) as string[],
      idempotencyKey: r.idempotencyKey,
      prevHash: r.prevHash,
      hash: r.hash,
      createdAt: r.createdAt.toISOString(),
    })),
  });
}
