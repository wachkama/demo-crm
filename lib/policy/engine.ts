import { differenceInDays } from "date-fns";
import type {
  PolicyEvaluationInput,
  PolicyEvaluationResult,
  RefundDecision,
} from "@/lib/types";

const ELECTRONICS_CATEGORIES = ["electronics", "computers", "phones", "tablets"];

/** Strict return window — days from delivery (Rule 1). */
export const REFUND_WINDOW_DAYS = 45;

export function evaluateRefundPolicy(
  input: PolicyEvaluationInput
): PolicyEvaluationResult {
  const rulesTriggered: string[] = [];
  const reasons: string[] = [];
  let decision: RefundDecision = "approved";
  let requiresManagerReview = false;
  let requiresFeeConfirmation = false;
  let restockingFeePercent: number | undefined;

  const { customer, order, recentRefundCount, requestDate, refundAmount } = input;
  const amount = refundAmount ?? order.orderValue;

  // Rule 6: Fraud flag — automatic deny
  if (customer.fraudFlag) {
    rulesTriggered.push("Rule 6");
    reasons.push("Account has an active fraud flag. All refunds are automatically denied.");
    return { decision: "denied", rulesTriggered, reasons, requiresManagerReview: false };
  }

  // Rule 2: Digital products — non-refundable
  if (order.digitalProduct) {
    rulesTriggered.push("Rule 2");
    reasons.push("Digital products are non-refundable per company policy.");
    return { decision: "denied", rulesTriggered, reasons, requiresManagerReview: false };
  }

  // Rule 8: Subscriptions — 7-day window
  if (order.isSubscription) {
    const daysSinceOrder = differenceInDays(requestDate, order.orderDate);
    if (daysSinceOrder > 7) {
      rulesTriggered.push("Rule 8");
      reasons.push(
        `Subscription refund requested ${daysSinceOrder} days after purchase. Subscriptions are refundable only within 7 days.`
      );
      decision = "denied";
    }
  }

  // Rule 11: Final sale — deny unless defective (then manual review)
  if (order.finalSale) {
    rulesTriggered.push("Rule 11");
    if (order.damaged) {
      reasons.push(
        "Final-sale item reported defective on arrival — requires human review before refund."
      );
      requiresManagerReview = true;
      decision = "manual_review";
    } else {
      reasons.push("This item was marked final sale and is not eligible for return.");
      decision = "denied";
    }
  }

  // Rule 1: 45-day delivery window
  if (order.deliveredDate) {
    const daysSinceDelivery = differenceInDays(requestDate, order.deliveredDate);
    if (daysSinceDelivery > REFUND_WINDOW_DAYS) {
      rulesTriggered.push("Rule 1");
      reasons.push(
        `Refund requested ${daysSinceDelivery} days after delivery. Refunds must be requested within ${REFUND_WINDOW_DAYS} days of delivery.`
      );
      decision = "denied";
    }
  } else if (!order.isSubscription) {
    rulesTriggered.push("Rule 1");
    reasons.push(`Order has no delivery date on file. Cannot verify ${REFUND_WINDOW_DAYS}-day refund window.`);
    decision = "denied";
  }

  // Rule 4: Damaged products qualify (does not override final-sale manual review)
  if (order.damaged) {
    rulesTriggered.push("Rule 4");
    reasons.push("Product reported as damaged — qualifies for refund review.");
    if (decision === "manual_review") {
      // keep manual_review (e.g. final sale + defective)
    } else if (decision === "denied" && rulesTriggered.includes("Rule 1")) {
      // Damaged doesn't override late delivery
    } else if (decision !== "denied") {
      decision = "approved";
    }
  }

  // Rule 3: Opened electronics
  const isElectronics = ELECTRONICS_CATEGORIES.some((cat) =>
    order.category.toLowerCase().includes(cat)
  );
  if (isElectronics && order.opened && !order.damaged) {
    rulesTriggered.push("Rule 3");
    reasons.push("Opened electronics are not refundable unless damaged.");
    decision = "denied";
  }

  // Rule 7: Frequent returns
  if (recentRefundCount > 5) {
    rulesTriggered.push("Rule 7");
    reasons.push(
      `Customer has ${recentRefundCount} refunds in the past 6 months. Manual review required.`
    );
    requiresManagerReview = true;
    decision = "manual_review";
  }

  // Rule 9: High-value refunds
  if (amount > 1000) {
    rulesTriggered.push("Rule 9");
    reasons.push(`Refund amount $${amount.toFixed(2)} exceeds $1,000 threshold. Manager approval required.`);
    requiresManagerReview = true;
    decision = "manual_review";
  }

  // Rule 5: VIP exception for borderline denials
  if (customer.vipStatus && decision === "denied") {
    const triggered = [...rulesTriggered];
    const borderlineOnly =
      triggered.length > 0 &&
      triggered.every((r) => r === "Rule 1" || r === "Rule 3");

    if (borderlineOnly) {
      rulesTriggered.push("Rule 5");
      reasons.push("VIP customer flagged for manager review exception on borderline case.");
      requiresManagerReview = true;
      decision = "manual_review";
    }
  }

  if (decision === "approved" && rulesTriggered.length === 0) {
    reasons.push("Your order meets our refund guidelines.");
    rulesTriggered.push("eligible");
  }

  // Electronics restocking fee: approved unopened returns need explicit consent before payout.
  if (
    decision === "approved" &&
    isElectronics &&
    !order.damaged &&
    !order.opened
  ) {
    restockingFeePercent = 15;
    requiresFeeConfirmation = true;
    reasons.push(
      "A 15% restocking fee applies to unopened electronics returns. User confirmation required before issuing refund."
    );
  }

  return {
    decision,
    rulesTriggered,
    reasons,
    requiresManagerReview,
    requiresFeeConfirmation,
    restockingFeePercent,
  };
}
