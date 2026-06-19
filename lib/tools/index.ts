import { prisma } from "@/lib/db";
import { persistAndEmitLog } from "@/lib/events/log-bus";
import { loadPolicyMarkdown } from "@/lib/policy/document";
import { evaluateRefundPolicy } from "@/lib/policy/engine";
import { subMonths } from "date-fns";

const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 500;

async function withRetry<T>(
  fn: () => Promise<T>,
  sessionId: string,
  step: number,
  tool: string,
  input: Record<string, unknown>
): Promise<T> {
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      await persistAndEmitLog(
        sessionId,
        step,
        tool,
        { ...input, attempt },
        { error: lastError.message },
        attempt < MAX_RETRIES ? "retry" : "error"
      );
      if (attempt < MAX_RETRIES) {
        await new Promise((r) => setTimeout(r, RETRY_DELAY_MS * attempt));
      }
    }
  }

  throw lastError ?? new Error(`${tool} failed after retries`);
}

export async function getCustomerProfile(customerId: string, sessionId: string, step = 1) {
  const input = { customerId };

  const customer = await withRetry(
    () =>
      prisma.customer.findUnique({
        where: { id: customerId },
      }),
    sessionId,
    step,
    "getCustomerProfile",
    input
  );

  if (!customer) {
    const output = { error: "Customer not found" };
    await persistAndEmitLog(sessionId, step, "getCustomerProfile", input, output, "error");
    throw new Error(`Customer ${customerId} not found`);
  }

  const output = {
    id: customer.id,
    fullName: customer.fullName,
    email: customer.email,
    vipStatus: customer.vipStatus,
    accountAgeMonths: customer.accountAgeMonths,
    totalOrders: customer.totalOrders,
    fraudFlag: customer.fraudFlag,
    lifetimeSpend: customer.lifetimeSpend,
  };

  await persistAndEmitLog(sessionId, step, "getCustomerProfile", input, output);
  return output;
}

export async function getCustomerOrders(customerId: string, sessionId: string, step = 2) {
  const input = { customerId };

  const orders = await withRetry(
    () =>
      prisma.order.findMany({
        where: { customerId },
        orderBy: { orderDate: "desc" },
      }),
    sessionId,
    step,
    "getCustomerOrders",
    input
  );

  const output = orders.map((o) => ({
    id: o.id,
    productName: o.productName,
    category: o.category,
    orderDate: o.orderDate.toISOString(),
    orderValue: o.orderValue,
    deliveredDate: o.deliveredDate?.toISOString() ?? null,
    damaged: o.damaged,
    opened: o.opened,
    digitalProduct: o.digitalProduct,
    isSubscription: o.isSubscription,
  }));

  await persistAndEmitLog(sessionId, step, "getCustomerOrders", input, { orders: output });
  return output;
}

export async function getRefundHistory(customerId: string, sessionId: string, step = 3) {
  const input = { customerId };

  const history = await withRetry(
    () =>
      prisma.refundHistory.findMany({
        where: { customerId },
        orderBy: { date: "desc" },
      }),
    sessionId,
    step,
    "getRefundHistory",
    input
  );

  const output = history.map((h) => ({
    id: h.id,
    approved: h.approved,
    reason: h.reason,
    date: h.date.toISOString(),
    amount: h.amount,
  }));

  await persistAndEmitLog(sessionId, step, "getRefundHistory", input, { history: output });
  return output;
}

export async function loadRefundPolicy(sessionId: string, step = 4) {
  const input = {};

  const policyText = await withRetry(
    () => loadPolicyMarkdown(),
    sessionId,
    step,
    "loadRefundPolicy",
    input
  );

  const output = { policyLength: policyText.length, loaded: true };
  await persistAndEmitLog(sessionId, step, "loadRefundPolicy", input, output);
  return policyText;
}

export async function evaluatePolicyTool(
  sessionId: string,
  customerId: string,
  orderId: string,
  requestDate: Date,
  step = 5
) {
  const input = { customerId, orderId, requestDate: requestDate.toISOString() };

  const customer = await prisma.customer.findUnique({ where: { id: customerId } });
  const order = await prisma.order.findUnique({ where: { id: orderId } });

  if (!customer || !order) {
    throw new Error("Customer or order not found for policy evaluation");
  }

  const sixMonthsAgo = subMonths(requestDate, 6);
  const recentRefunds = await prisma.refundHistory.count({
    where: {
      customerId,
      date: { gte: sixMonthsAgo },
      approved: true,
    },
  });

  const result = evaluateRefundPolicy({
    customerId,
    orderId,
    requestDate,
    customer: {
      vipStatus: customer.vipStatus,
      fraudFlag: customer.fraudFlag,
    },
    order: {
      category: order.category,
      orderValue: order.orderValue,
      deliveredDate: order.deliveredDate,
      damaged: order.damaged,
      opened: order.opened,
      digitalProduct: order.digitalProduct,
      isSubscription: order.isSubscription,
      orderDate: order.orderDate,
      finalSale: order.finalSale,
    },
    recentRefundCount: recentRefunds,
  });

  const output = result as unknown as Record<string, unknown>;
  await persistAndEmitLog(sessionId, step, "evaluatePolicy", input, output);
  return result;
}

export async function createDecision(
  sessionId: string,
  policyResult: {
    decision: string;
    rulesTriggered: string[];
    reasons: string[];
  },
  step = 6
) {
  const input = { policyResult };
  const output = {
    decision: policyResult.decision,
    rulesTriggered: policyResult.rulesTriggered,
    reason: policyResult.reasons.join(" "),
    confidence: policyResult.decision === "approved" ? 0.95 : 0.99,
  };

  await persistAndEmitLog(sessionId, step, "createDecision", input, output);
  return output;
}

export async function managerReview(
  sessionId: string,
  customerId: string,
  orderId: string,
  policyResult: { rulesTriggered: string[]; reasons: string[] },
  step = 7
) {
  const input = { customerId, orderId, policyResult };
  const output = {
    status: "queued",
    queuePosition: Math.floor(Math.random() * 5) + 1,
    estimatedReviewHours: 24,
    message: "Case escalated to manager review queue per policy requirements.",
    rulesTriggered: policyResult.rulesTriggered,
  };

  await persistAndEmitLog(sessionId, step, "managerReview", input, output);
  return output;
}
