import { createHash } from "crypto";
import { prisma } from "@/lib/db";

const GENESIS_HASH = "GENESIS";

export interface AppendRefundInput {
  sessionId: string;
  customerId: string;
  orderId: string;
  amount: number;
  decision: string;
  rulesTriggered: string[];
}

export interface RefundLedgerRow {
  id: number;
  sessionId: string;
  customerId: string;
  orderId: string;
  amount: number;
  decision: string;
  rulesTriggered: string;
  idempotencyKey: string;
  prevHash: string;
  hash: string;
  createdAt: Date;
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/**
 * Deterministic serialization of the ledger payload. MUST stay identical between
 * write (appendRefund) and verification (verifyLedgerChain) or the chain breaks.
 */
function canonicalPayload(fields: {
  sessionId: string;
  customerId: string;
  orderId: string;
  amount: number;
  decision: string;
  rulesTriggered: string;
  idempotencyKey: string;
  prevHash: string;
}): string {
  return [
    fields.prevHash,
    fields.idempotencyKey,
    fields.sessionId,
    fields.customerId,
    fields.orderId,
    fields.amount.toFixed(2),
    fields.decision,
    fields.rulesTriggered,
  ].join("|");
}

export function idempotencyKeyFor(sessionId: string, orderId: string): string {
  return `${sessionId}:${orderId}`;
}

/**
 * Append a refund to the immutable ledger. Idempotent per (session, order):
 * a second call with the same key returns the existing entry without writing.
 */
export async function appendRefund(
  input: AppendRefundInput
): Promise<{ entry: RefundLedgerRow; created: boolean }> {
  const idempotencyKey = idempotencyKeyFor(input.sessionId, input.orderId);

  const existing = await prisma.refundLedger.findUnique({ where: { idempotencyKey } });
  if (existing) return { entry: existing, created: false };

  const last = await prisma.refundLedger.findFirst({ orderBy: { id: "desc" } });
  const prevHash = last?.hash ?? GENESIS_HASH;
  const rulesTriggered = JSON.stringify(input.rulesTriggered);

  const hash = sha256(
    canonicalPayload({
      sessionId: input.sessionId,
      customerId: input.customerId,
      orderId: input.orderId,
      amount: input.amount,
      decision: input.decision,
      rulesTriggered,
      idempotencyKey,
      prevHash,
    })
  );

  try {
    const entry = await prisma.refundLedger.create({
      data: {
        sessionId: input.sessionId,
        customerId: input.customerId,
        orderId: input.orderId,
        amount: input.amount,
        decision: input.decision,
        rulesTriggered,
        idempotencyKey,
        prevHash,
        hash,
      },
    });
    return { entry, created: true };
  } catch (error) {
    // Unique-constraint race: another writer inserted the same key first.
    const racedEntry = await prisma.refundLedger.findUnique({ where: { idempotencyKey } });
    if (racedEntry) return { entry: racedEntry, created: false };
    throw error;
  }
}

/**
 * Recompute the hash chain from genesis and report the first tampered/broken row.
 */
export async function verifyLedgerChain(): Promise<{
  valid: boolean;
  brokenAt: number | null;
  count: number;
}> {
  const rows = await prisma.refundLedger.findMany({ orderBy: { id: "asc" } });
  let prevHash = GENESIS_HASH;

  for (const row of rows) {
    const expected = sha256(
      canonicalPayload({
        sessionId: row.sessionId,
        customerId: row.customerId,
        orderId: row.orderId,
        amount: row.amount,
        decision: row.decision,
        rulesTriggered: row.rulesTriggered,
        idempotencyKey: row.idempotencyKey,
        prevHash,
      })
    );
    if (row.prevHash !== prevHash || row.hash !== expected) {
      return { valid: false, brokenAt: row.id, count: rows.length };
    }
    prevHash = row.hash;
  }

  return { valid: true, brokenAt: null, count: rows.length };
}
