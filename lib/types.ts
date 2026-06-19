export type RefundDecision = "approved" | "denied" | "manual_review";

export interface AgentLogEvent {
  timestamp: string;
  step: number;
  tool: string;
  input: Record<string, unknown>;
  output: Record<string, unknown>;
  status: "success" | "error" | "retry";
  sessionId: string;
}

export interface PolicyEvaluationInput {
  customerId: string;
  orderId: string;
  requestDate: Date;
  refundAmount?: number;
  customer: {
    vipStatus: boolean;
    fraudFlag: boolean;
  };
  order: {
    category: string;
    orderValue: number;
    deliveredDate: Date | null;
    damaged: boolean;
    opened: boolean;
    digitalProduct: boolean;
    isSubscription: boolean;
    orderDate: Date;
    finalSale?: boolean;
  };
  recentRefundCount: number;
}

export interface PolicyEvaluationResult {
  decision: RefundDecision;
  rulesTriggered: string[];
  reasons: string[];
  requiresManagerReview: boolean;
  /** Electronics returns may need explicit user consent before fee deduction. */
  requiresFeeConfirmation?: boolean;
  restockingFeePercent?: number;
}

export interface AgentDecision {
  decision: RefundDecision;
  reason: string;
  rulesTriggered: string[];
  confidence: number;
}

export interface RefundRequestContext {
  sessionId: string;
  customerId: string;
  orderId: string;
  userMessage: string;
  requestDate: Date;
}

export interface AgentState {
  sessionId: string;
  customerId: string;
  orderId: string;
  userMessage: string;
  requestDate: string;
  customerProfile: Record<string, unknown> | null;
  orders: Record<string, unknown>[] | null;
  refundHistory: Record<string, unknown>[] | null;
  policyText: string | null;
  policyResult: PolicyEvaluationResult | null;
  decision: AgentDecision | null;
  response: string | null;
  error: string | null;
}
