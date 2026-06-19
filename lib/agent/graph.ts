import {
  StateGraph,
  START,
  END,
  Annotation,
  MessagesAnnotation,
} from "@langchain/langgraph";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import {
  createAgentModel,
  createConversationalModel,
  createFollowUpModel,
  hasLlmConfigured,
} from "@/lib/agent/llm";
import {
  AIMessage,
  HumanMessage,
  SystemMessage,
  ToolMessage,
  isAIMessage,
} from "@langchain/core/messages";
import type { StructuredToolInterface } from "@langchain/core/tools";
import type { RunnableConfig } from "@langchain/core/runnables";
import type { AgentDecision, PolicyEvaluationResult } from "@/lib/types";
import {
  buildAgentSystemPrompt,
  buildConversationalSystemPrompt,
  buildFollowUpSystemPrompt,
  buildTerminalFallback,
  formatPolicyReasonForCustomer,
  getConversationalSystemPrompt,
  type ConversationalRefundStatus,
} from "@/lib/prompts/system";
import { routeAfterAgent, routeAfterTools, shouldEscalateForLoop } from "@/lib/agent/router";
import {
  createAgentTools,
  evaluatePolicyForContext,
  executeRefundForContext,
  type AgentRunContext,
  type ExecuteRefundResult,
} from "@/lib/agent/tools";
import {
  getCustomerProfile,
  getCustomerOrders,
  getRefundHistory,
  loadRefundPolicy,
  evaluatePolicyTool,
  createDecision,
  managerReview,
} from "@/lib/tools";
import { persistAndEmitLog } from "@/lib/events/log-bus";
import { prisma } from "@/lib/db";

const AgentAnnotation = Annotation.Root({
  ...MessagesAnnotation.spec,
  sessionId: Annotation<string>,
  customerId: Annotation<string>,
  orderId: Annotation<string>,
  policyResult: Annotation<PolicyEvaluationResult | null>,
  decision: Annotation<AgentDecision | null>,
  response: Annotation<string | null>,
  refund: Annotation<ExecuteRefundResult | null>,
  refundStatus: Annotation<AgentDecision["decision"] | null>,
  requiresHumanEscalation: Annotation<boolean>,
});

type AgentStateType = typeof AgentAnnotation.State;

interface AgentConfigurable {
  tools: StructuredToolInterface[];
  ctx: AgentRunContext;
  model: BaseChatModel;
}

function getConfigurable(config: RunnableConfig): AgentConfigurable {
  const c = config.configurable as Partial<AgentConfigurable> | undefined;
  if (!c?.tools || !c?.ctx || !c?.model) {
    throw new Error("Refund agent graph invoked without required configurable context");
  }
  return c as AgentConfigurable;
}

function confidenceFor(decision: AgentDecision["decision"]): number {
  return decision === "approved" ? 0.95 : 0.99;
}

function refundStatusForDecision(decision: AgentDecision["decision"]): ConversationalRefundStatus {
  if (decision === "approved") return "approved";
  if (decision === "denied") return "denied";
  return "escalated";
}

async function generateStateSpecificResponse(params: {
  refundStatus: ConversationalRefundStatus;
  policyReason: string;
  productName: string;
  messages: BaseMessage[];
}): Promise<string> {
  const fallback = buildTerminalFallback(
    params.refundStatus,
    params.policyReason,
    params.productName
  );

  if (!hasLlmConfigured()) {
    return fallback;
  }

  try {
    const model = createConversationalModel();
    const system = new SystemMessage(
      getConversationalSystemPrompt(params.refundStatus, params.policyReason)
    );
    const recent = params.messages.slice(-6);
    const ai = await model.invoke([
      system,
      ...recent,
      new HumanMessage("Deliver your response to the customer now."),
    ]);
    const text = typeof ai.content === "string" ? ai.content.trim() : "";
    return text || fallback;
  } catch {
    return fallback;
  }
}

// --- Graph nodes (LLM-driven tool-calling loop) ---

async function agentNode(state: AgentStateType, config: RunnableConfig) {
  const { tools, model } = getConfigurable(config);
  if (!model.bindTools) {
    throw new Error("Configured LLM does not support tool calling");
  }
  const llm = model.bindTools(tools);
  const ai = await llm.invoke(state.messages);
  return { messages: [ai] };
}

async function toolsNode(state: AgentStateType, config: RunnableConfig) {
  const { tools } = getConfigurable(config);
  const byName = new Map(tools.map((t) => [t.name, t]));
  const last = state.messages[state.messages.length - 1];
  const calls = (isAIMessage(last) ? last.tool_calls : undefined) ?? [];

  const messages: ToolMessage[] = [];
  for (const call of calls) {
    const selected = byName.get(call.name);
    if (!selected) {
      messages.push(
        new ToolMessage({
          content: JSON.stringify({ error: `Unknown tool: ${call.name}` }),
          tool_call_id: call.id ?? "",
          name: call.name,
        })
      );
      continue;
    }
    const result = (await selected.invoke({ ...call, type: "tool_call" })) as ToolMessage;
    messages.push(result);
  }

  return { messages };
}

function shouldContinue(state: AgentStateType): "tools" | "finalize" {
  return routeAfterAgent(state);
}

function shouldContinueAfterTools(state: AgentStateType): "agent" | "finalize" {
  return routeAfterTools(state);
}

async function finalizeNode(state: AgentStateType, config: RunnableConfig) {
  const { ctx } = getConfigurable(config);
  const loopEscalation = shouldEscalateForLoop(state.messages.length);

  if (loopEscalation) {
    await persistAndEmitLog(
      ctx.sessionId,
      ctx.step.value++,
      "anti_loop_escalation",
      { messageCount: state.messages.length },
      { reason: "Conversation exceeded message budget — escalating to human." }
    );
  }

  // The engine — not the LLM — is the decision authority. If the model somehow
  // skipped verify_policy, run it now so a compliant decision always exists.
  let policyResult = ctx.captured.policyResult;
  if (!policyResult) {
    policyResult = await evaluatePolicyForContext(ctx, ctx.customerId, ctx.orderId);
    await persistAndEmitLog(
      ctx.sessionId,
      ctx.step.value++,
      "verify_policy",
      { customerId: ctx.customerId, orderId: ctx.orderId, mode: "safety_net" },
      policyResult as unknown as Record<string, unknown>
    );
  }

  const decision: AgentDecision = {
    decision: policyResult.decision,
    reason: formatPolicyReasonForCustomer(policyResult.reasons),
    rulesTriggered: policyResult.rulesTriggered,
    confidence: confidenceFor(policyResult.decision),
  };

  if (policyResult.requiresManagerReview) {
    await persistAndEmitLog(
      ctx.sessionId,
      ctx.step.value++,
      "manager_review",
      { customerId: ctx.customerId, orderId: ctx.orderId },
      {
        status: "queued",
        estimatedReviewHours: 24,
        rulesTriggered: policyResult.rulesTriggered,
      }
    );
  }

  // Server-authoritative refund execution: always record an approved refund to
  // the immutable ledger, even if the LLM never called execute_refund itself.
  // Idempotent, so it won't double-issue if the LLM already did.
  // Skip auto-execution when a restocking fee needs explicit customer consent.
  let refund: ExecuteRefundResult | null = null;
  if (policyResult.decision === "approved" && !policyResult.requiresFeeConfirmation) {
    refund = await executeRefundForContext(ctx, policyResult);
  }

  const [customer, order] = await Promise.all([
    prisma.customer.findUnique({ where: { id: ctx.customerId } }),
    prisma.order.findUnique({ where: { id: ctx.orderId } }),
  ]);
  const productName = order?.productName ?? "your item";

  const conversationalStatus = refundStatusForDecision(decision.decision);
  const response = await generateStateSpecificResponse({
    refundStatus: conversationalStatus,
    policyReason: decision.reason,
    productName,
    messages: state.messages,
  });

  await persistAndEmitLog(
    ctx.sessionId,
    ctx.step.value++,
    "createDecision",
    { decision: decision.decision },
    {
      reason: decision.reason,
      rulesTriggered: decision.rulesTriggered,
      confidence: decision.confidence,
    }
  );

  return {
    decision,
    response,
    policyResult,
    refund,
    refundStatus: decision.decision,
    requiresHumanEscalation: loopEscalation,
  };
}

// Compile the graph once at module load.
// flows in via `config.configurable`, so there is no per-request recompile.
const refundAgentGraph = new StateGraph(AgentAnnotation)
  .addNode("agent", agentNode)
  .addNode("tools", toolsNode)
  .addNode("finalize", finalizeNode)
  .addEdge(START, "agent")
  .addConditionalEdges("agent", shouldContinue, {
    tools: "tools",
    finalize: "finalize",
  })
  .addConditionalEdges("tools", shouldContinueAfterTools, {
    agent: "agent",
    finalize: "finalize",
  })
  .addEdge("finalize", END)
  .compile();

export interface RefundAgentResult {
  decision: AgentDecision;
  response: string;
  policyResult: PolicyEvaluationResult;
  refund: ExecuteRefundResult | null;
  requiresHumanEscalation?: boolean;
}

/** Load prior turns for a session as LangChain messages (conversation memory). */
async function loadSessionHistory(sessionId: string, limit = 12) {
  const rows = await prisma.chatMessage.findMany({
    where: { sessionId },
    orderBy: { createdAt: "asc" },
  });
  return rows
    .slice(-limit)
    .filter((r) => r.role !== "system")
    .map((r) =>
      r.role === "user" ? new HumanMessage(r.content) : new AIMessage(r.content)
    );
}

async function runAgenticGraph(params: {
  sessionId: string;
  customerId: string;
  orderId: string;
  userMessage: string;
  requestDate: Date;
}): Promise<RefundAgentResult> {
  const ctx: AgentRunContext = {
    sessionId: params.sessionId,
    customerId: params.customerId,
    orderId: params.orderId,
    requestDate: params.requestDate,
    step: { value: 1 },
    captured: { policyResult: null },
  };

  await persistAndEmitLog(
    params.sessionId,
    0,
    "collectRequest",
    {
      userMessage: params.userMessage,
      customerId: params.customerId,
      orderId: params.orderId,
    },
    { received: true, mode: "agentic" }
  );

  const model = createAgentModel();
  const { tools } = createAgentTools(ctx);

  const [customer, order] = await Promise.all([
    prisma.customer.findUnique({ where: { id: params.customerId } }),
    prisma.order.findUnique({ where: { id: params.orderId } }),
  ]);

  const systemMessage = new SystemMessage(
    buildAgentSystemPrompt({
      customerId: params.customerId,
      orderId: params.orderId,
      productName: order?.productName ?? "your item",
      customerName: customer?.fullName ?? params.customerId,
      requestDate: params.requestDate.toISOString().slice(0, 10),
    })
  );
  const history = await loadSessionHistory(params.sessionId);
  const seededMessages =
    history.length > 0
      ? [systemMessage, ...history]
      : [systemMessage, new HumanMessage(params.userMessage)];

  const result = await refundAgentGraph.invoke(
    {
      messages: seededMessages,
      sessionId: params.sessionId,
      customerId: params.customerId,
      orderId: params.orderId,
      policyResult: null,
      decision: null,
      response: null,
      refund: null,
      refundStatus: null,
      requiresHumanEscalation: false,
    },
    { configurable: { tools, ctx, model }, recursionLimit: 20 }
  );

  return {
    decision: result.decision!,
    response:
      result.response ??
      buildTerminalFallback(
        refundStatusForDecision(result.decision!.decision),
        result.decision!.reason,
        order?.productName
      ),
    policyResult: result.policyResult!,
    refund: result.refund ?? null,
    requiresHumanEscalation: result.requiresHumanEscalation ?? false,
  };
}

/**
 * Deterministic pipeline used when no LLM key is configured. Preserves the
 * original offline behavior and emits the same trace steps.
 */
async function runDeterministicPipeline(params: {
  sessionId: string;
  customerId: string;
  orderId: string;
  userMessage: string;
  requestDate: Date;
}): Promise<RefundAgentResult> {
  const { sessionId, customerId, orderId, userMessage, requestDate } = params;

  await persistAndEmitLog(
    sessionId,
    0,
    "collectRequest",
    { userMessage, customerId, orderId },
    { received: true, mode: "deterministic" }
  );

  await getCustomerProfile(customerId, sessionId, 1);
  await getCustomerOrders(customerId, sessionId, 2);
  await getRefundHistory(customerId, sessionId, 3);
  await loadRefundPolicy(sessionId, 4);

  const policyResult = await evaluatePolicyTool(sessionId, customerId, orderId, requestDate, 5);
  const decisionOutput = await createDecision(sessionId, policyResult, 6);

  if (policyResult.decision === "manual_review") {
    await managerReview(sessionId, customerId, orderId, policyResult, 7);
  }

  const decision: AgentDecision = {
    decision: decisionOutput.decision as AgentDecision["decision"],
    reason: decisionOutput.reason,
    rulesTriggered: decisionOutput.rulesTriggered,
    confidence: decisionOutput.confidence,
  };

  // Server-authoritative refund execution on approval (idempotent ledger write).
  let refund: ExecuteRefundResult | null = null;
  if (policyResult.decision === "approved" && !policyResult.requiresFeeConfirmation) {
    const ctx: AgentRunContext = {
      sessionId,
      customerId,
      orderId,
      requestDate,
      step: { value: 7 },
      captured: { policyResult },
    };
    refund = await executeRefundForContext(ctx, policyResult);
  }

  const response = buildTerminalFallback(
    refundStatusForDecision(decision.decision),
    formatPolicyReasonForCustomer(policyResult.reasons),
    undefined
  );
  await persistAndEmitLog(sessionId, 8, "generateResponse", { mode: "fallback" }, { response });

  return { decision, response, policyResult, refund };
}

export interface FollowUpResult {
  response: string;
}

export interface ConversationalResult {
  response: string;
}

function buildConversationalFallback(intent: "greeting" | "clarify", orderId: string): string {
  if (intent === "greeting") {
    return `Hey! I'm Alex — happy to help with order ${orderId}. What went wrong with your order?`;
  }
  return `Got it. What's the issue with order ${orderId}? (e.g. damaged, wrong item, late delivery)`;
}

/**
 * Greet or clarify without running the policy engine or setting a session decision.
 */
export async function runConversationalTurn(params: {
  sessionId: string;
  customerId: string;
  orderId: string;
  userMessage: string;
  intent: "greeting" | "clarify";
}): Promise<ConversationalResult> {
  await persistAndEmitLog(
    params.sessionId,
    0,
    "collectRequest",
    {
      userMessage: params.userMessage,
      customerId: params.customerId,
      orderId: params.orderId,
    },
    { received: true, mode: "conversational", intent: params.intent }
  );

  if (!hasLlmConfigured()) {
    return {
      response: buildConversationalFallback(params.intent, params.orderId),
    };
  }

  try {
    const history = await loadSessionHistory(params.sessionId);
    const model = createConversationalModel();
    const system = new SystemMessage(
      buildConversationalSystemPrompt({
        customerId: params.customerId,
        orderId: params.orderId,
        requestDate: new Date().toISOString().slice(0, 10),
        intent: params.intent,
      })
    );
    const messages =
      history.length > 0
        ? [system, ...history]
        : [system, new HumanMessage(params.userMessage)];
    const ai = await model.invoke(messages);
    const response = typeof ai.content === "string" ? ai.content.trim() : "";
    return {
      response: response || buildConversationalFallback(params.intent, params.orderId),
    };
  } catch {
    return {
      response: buildConversationalFallback(params.intent, params.orderId),
    };
  }
}

/**
 * Handle a follow-up message on an already-decided session. Does NOT re-run the
 * policy engine or re-issue refunds — it answers the customer's question in the
 * context of the existing decision.
 */
export async function runFollowUp(params: {
  sessionId: string;
  orderId: string;
  userMessage: string;
  decision: string;
  reason: string | null;
}): Promise<FollowUpResult> {
  const label =
    params.decision === "approved"
      ? "approved"
      : params.decision === "denied"
        ? "denied"
        : "submitted for manual review";

  if (!hasLlmConfigured()) {
    const reason = params.reason ? ` ${params.reason}` : "";
    return {
      response: `Your refund request for order ${params.orderId} has already been ${label}.${reason} If you'd like to speak with a human agent, just let me know.`,
    };
  }

  try {
    const history = await loadSessionHistory(params.sessionId);
    const model = createFollowUpModel();
    const system = new SystemMessage(
      buildFollowUpSystemPrompt({
        orderId: params.orderId,
        decision: params.decision,
        reason: params.reason,
      })
    );
    const messages =
      history.length > 0 ? [system, ...history] : [system, new HumanMessage(params.userMessage)];
    const ai = await model.invoke(messages);
    const response = typeof ai.content === "string" ? ai.content : "";
    return {
      response: response.trim() || `Your refund request for order ${params.orderId} was ${label}.`,
    };
  } catch {
    const reason = params.reason ? ` ${params.reason}` : "";
    return { response: `Your refund request for order ${params.orderId} was ${label}.${reason}` };
  }
}

export async function runRefundAgent(params: {
  sessionId: string;
  customerId: string;
  orderId: string;
  userMessage: string;
  requestDate?: Date;
}): Promise<RefundAgentResult> {
  const requestDate = params.requestDate ?? new Date();
  const base = { ...params, requestDate };
  const hasApiKey = hasLlmConfigured();

  if (!hasApiKey) {
    return runDeterministicPipeline(base);
  }

  try {
    return await runAgenticGraph(base);
  } catch (error) {
    // Any agentic failure degrades to the deterministic engine so the customer
    // still receives a compliant decision.
    await persistAndEmitLog(
      params.sessionId,
      99,
      "agent_error",
      { error: error instanceof Error ? error.message : String(error) },
      { fallback: "deterministic" },
      "error"
    );
    return runDeterministicPipeline(base);
  }
}
