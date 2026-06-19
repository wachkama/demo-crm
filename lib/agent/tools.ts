import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { subMonths } from "date-fns";
import { prisma } from "@/lib/db";
import { evaluateRefundPolicy } from "@/lib/policy/engine";
import { persistAndEmitLog } from "@/lib/events/log-bus";
import { appendRefund } from "@/lib/ledger/refund-ledger";
import type { PolicyEvaluationResult } from "@/lib/types";

/**
 * Per-request context shared by the agent tools.
 * - `step` is a mutable counter so every tool call gets a monotonic trace step.
 * - `captured.policyResult` holds the AUTHORITATIVE engine verdict. The LLM never
 *   decides eligibility; it can only read this via the verify_policy tool result.
 */
export interface AgentRunContext {
  sessionId: string;
  customerId: string;
  orderId: string;
  requestDate: Date;
  step: { value: number };
  captured: { policyResult: PolicyEvaluationResult | null };
}

/**
 * Deterministic policy evaluation for a given customer/order.
 * Single source of truth, reused by the verify_policy tool and the graph safety net.
 */
export async function evaluatePolicyForContext(
  ctx: AgentRunContext,
  customerId: string,
  orderId: string
): Promise<PolicyEvaluationResult> {
  const customer = await prisma.customer.findUnique({ where: { id: customerId } });
  const order = await prisma.order.findUnique({ where: { id: orderId } });

  if (!customer || !order) {
    throw new Error("Customer or order not found for policy evaluation");
  }

  const sixMonthsAgo = subMonths(ctx.requestDate, 6);
  const recentRefundCount = await prisma.refundHistory.count({
    where: { customerId, date: { gte: sixMonthsAgo }, approved: true },
  });

  return evaluateRefundPolicy({
    customerId,
    orderId,
    requestDate: ctx.requestDate,
    customer: { vipStatus: customer.vipStatus, fraudFlag: customer.fraudFlag },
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
    recentRefundCount,
  });
}

export interface ExecuteRefundResult {
  issued: boolean;
  idempotent?: boolean;
  ledgerId?: number;
  amount?: number;
  hash?: string;
  reason?: string;
}

/**
 * Authoritative refund executor. Writes to the immutable ledger ONLY when the
 * engine verdict is "approved". Idempotent per (session, order). Shared by the
 * agentic graph, the deterministic pipeline, and the execute_refund tool — so a
 * refund can never be issued without an approved verify_policy result.
 */
export async function executeRefundForContext(
  ctx: AgentRunContext,
  policyResult: PolicyEvaluationResult,
  opts?: { orderId?: string; amount?: number }
): Promise<ExecuteRefundResult> {
  const step = ctx.step.value++;
  const orderId = opts?.orderId ?? ctx.orderId;

  if (policyResult.decision !== "approved") {
    const output: ExecuteRefundResult = {
      issued: false,
      reason: `Refund not authorized — engine decision is "${policyResult.decision}".`,
    };
    await persistAndEmitLog(
      ctx.sessionId,
      step,
      "execute_refund",
      { orderId },
      output as unknown as Record<string, unknown>,
      "error"
    );
    return output;
  }

  let amount = opts?.amount;
  if (amount == null) {
    const order = await prisma.order.findUnique({ where: { id: orderId } });
    amount = order?.orderValue ?? 0;
  }

  // Order-level idempotency: never re-issue for an order already in the ledger.
  const priorForOrder = await prisma.refundLedger.findFirst({ where: { orderId } });
  if (priorForOrder) {
    const output: ExecuteRefundResult = {
      issued: false,
      idempotent: true,
      ledgerId: priorForOrder.id,
      amount: priorForOrder.amount,
      hash: priorForOrder.hash,
      reason: "Refund was already processed for this order.",
    };
    await persistAndEmitLog(
      ctx.sessionId,
      step,
      "execute_refund",
      { orderId },
      output as unknown as Record<string, unknown>,
      "error"
    );
    return output;
  }

  const { entry, created } = await appendRefund({
    sessionId: ctx.sessionId,
    customerId: ctx.customerId,
    orderId,
    amount,
    decision: policyResult.decision,
    rulesTriggered: policyResult.rulesTriggered,
  });

  const output: ExecuteRefundResult = {
    issued: true,
    idempotent: !created,
    ledgerId: entry.id,
    amount: entry.amount,
    hash: entry.hash,
  };

  await persistAndEmitLog(
    ctx.sessionId,
    step,
    "execute_refund",
    { orderId, amount },
    output as unknown as Record<string, unknown>
  );
  return output;
}

export function createAgentTools(ctx: AgentRunContext) {
  const nextStep = () => ctx.step.value++;

  const lookupCustomer = tool(
    async ({ email, customerId }) => {
      const step = nextStep();
      const resolved = customerId ?? (email ? undefined : ctx.customerId);
      const input = { email: email ?? null, customerId: resolved ?? null };

      const customer = email
        ? await prisma.customer.findFirst({ where: { email } })
        : await prisma.customer.findUnique({ where: { id: resolved ?? ctx.customerId } });

      if (!customer) {
        const output = { error: "Customer not found" };
        await persistAndEmitLog(ctx.sessionId, step, "lookup_customer", input, output, "error");
        return JSON.stringify(output);
      }

      const orders = await prisma.order.findMany({
        where: { customerId: customer.id },
        orderBy: { orderDate: "desc" },
      });
      const sixMonthsAgo = subMonths(ctx.requestDate, 6);
      const recentRefundCount = await prisma.refundHistory.count({
        where: { customerId: customer.id, date: { gte: sixMonthsAgo }, approved: true },
      });

      const output = {
        customer: {
          id: customer.id,
          fullName: customer.fullName,
          email: customer.email,
          vipStatus: customer.vipStatus,
          fraudFlag: customer.fraudFlag,
          accountAgeMonths: customer.accountAgeMonths,
          lifetimeSpend: customer.lifetimeSpend,
          totalOrders: customer.totalOrders,
        },
        recentApprovedRefunds6mo: recentRefundCount,
        orders: orders.map((o) => ({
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
        })),
      };

      await persistAndEmitLog(ctx.sessionId, step, "lookup_customer", input, output);
      return JSON.stringify(output);
    },
    {
      name: "lookup_customer",
      description:
        "Look up a customer by email or customer ID. Returns the customer profile, recent orders, and the count of approved refunds in the last 6 months. Call this first to identify the customer and find the order in question.",
      schema: z.object({
        email: z.string().optional().describe("Customer email address, if the customer provided one"),
        customerId: z
          .string()
          .optional()
          .describe("Customer ID such as CUST-001, if already known from the session"),
      }),
    }
  );

  const getOrderDetails = tool(
    async ({ orderId }) => {
      const step = nextStep();
      const id = orderId || ctx.orderId;
      const input = { orderId: id };

      const order = await prisma.order.findUnique({ where: { id } });
      if (!order) {
        const output = { error: `Order ${id} not found` };
        await persistAndEmitLog(ctx.sessionId, step, "get_order_details", input, output, "error");
        return JSON.stringify(output);
      }

      if (order.customerId !== ctx.customerId) {
        const output = { error: `Order ${id} not found` };
        await persistAndEmitLog(
          ctx.sessionId,
          step,
          "get_order_details",
          input,
          { ...output, accessDenied: true, authenticatedCustomerId: ctx.customerId },
          "error"
        );
        return JSON.stringify(output);
      }

      const output = {
        id: order.id,
        customerId: order.customerId,
        productName: order.productName,
        category: order.category,
        orderDate: order.orderDate.toISOString(),
        orderValue: order.orderValue,
        deliveredDate: order.deliveredDate?.toISOString() ?? null,
        damaged: order.damaged,
        opened: order.opened,
        digitalProduct: order.digitalProduct,
        isSubscription: order.isSubscription,
      };

      await persistAndEmitLog(ctx.sessionId, step, "get_order_details", input, output);
      return JSON.stringify(output);
    },
    {
      name: "get_order_details",
      description:
        "Get full details for a specific order (dates, value, category, and condition flags such as damaged/opened/digital/subscription). Use the order ID found via lookup_customer.",
      schema: z.object({
        orderId: z.string().describe("The order ID to inspect, e.g. ORD-001"),
      }),
    }
  );

  const verifyPolicy = tool(
    async ({ customerId, orderId }) => {
      const step = nextStep();
      const cId = customerId || ctx.customerId;
      const oId = orderId || ctx.orderId;
      const input = { customerId: cId, orderId: oId, requestDate: ctx.requestDate.toISOString() };

      try {
        const order = await prisma.order.findUnique({ where: { id: oId } });
        if (!order || order.customerId !== cId) {
          const output = { error: "Order not found for this customer" };
          await persistAndEmitLog(ctx.sessionId, step, "verify_policy", input, output, "error");
          return JSON.stringify(output);
        }

        const result = await evaluatePolicyForContext(ctx, cId, oId);
        ctx.captured.policyResult = result; // authoritative verdict
        await persistAndEmitLog(
          ctx.sessionId,
          step,
          "verify_policy",
          input,
          result as unknown as Record<string, unknown>
        );
        return JSON.stringify(result);
      } catch (error) {
        const output = { error: error instanceof Error ? error.message : "verify_policy failed" };
        await persistAndEmitLog(ctx.sessionId, step, "verify_policy", input, output, "error");
        return JSON.stringify(output);
      }
    },
    {
      name: "verify_policy",
      description:
        "Run the deterministic refund policy engine for a customer + order. This is the ONLY source of the eligibility decision — you must call it before concluding, and you may not contradict its result. Returns { decision: approved|denied|manual_review, rulesTriggered, reasons }.",
      schema: z.object({
        customerId: z.string().optional().describe("Customer ID (defaults to the session customer)"),
        orderId: z.string().optional().describe("Order ID to evaluate (defaults to the session order)"),
      }),
    }
  );

  const executeRefund = tool(
    async ({ orderId }) => {
      const policyResult = ctx.captured.policyResult;
      const oId = orderId || ctx.orderId;

      if (policyResult?.requiresFeeConfirmation) {
        const step = nextStep();
        const output = {
          issued: false,
          error:
            "Restocking fee confirmation required before execute_refund. Ask the customer to confirm the fee deduction.",
        };
        await persistAndEmitLog(ctx.sessionId, step, "execute_refund", { orderId: oId }, output, "error");
        return JSON.stringify(output);
      }

      if (!policyResult || policyResult.decision !== "approved") {
        const step = nextStep();
        const output = {
          issued: false,
          error:
            "Refund not authorized: verify_policy must return 'approved' before execute_refund.",
          decision: policyResult?.decision ?? "not_evaluated",
        };
        await persistAndEmitLog(ctx.sessionId, step, "execute_refund", { orderId: oId }, output, "error");
        return JSON.stringify(output);
      }

      const result = await executeRefundForContext(ctx, policyResult, { orderId: oId });
      return JSON.stringify(result);
    },
    {
      name: "execute_refund",
      description:
        "Issue the refund and record it in the immutable ledger. ONLY call this after verify_policy has returned 'approved' AND any restocking fee has been confirmed by the customer. Refund amount is always taken from the database — never user-supplied. Idempotent per order.",
      schema: z.object({
        orderId: z.string().optional().describe("Order ID to refund (defaults to the session order)"),
      }),
    }
  );

  return { tools: [lookupCustomer, getOrderDetails, verifyPolicy, executeRefund] };
}
