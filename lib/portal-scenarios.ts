import { differenceInDays } from "date-fns";
import { REFUND_WINDOW_DAYS } from "@/lib/policy/engine";

export type ScenarioBadgeVariant =
  | "refunded"
  | "final_sale"
  | "fraud"
  | "vip"
  | "expired"
  | "electronics"
  | "valid";

export interface ScenarioBadge {
  label: string;
  variant: ScenarioBadgeVariant;
}

export interface ScenarioOrderInput {
  id: string;
  productName: string;
  category: string;
  orderValue: number;
  deliveredDate: Date | string | null;
  finalSale?: boolean;
  opened?: boolean;
}

export interface ScenarioCustomerInput {
  id: string;
  fullName: string;
  email: string;
  vipStatus: boolean;
  fraudFlag: boolean;
  lifetimeSpend: number;
  approvedRefundCount: number;
  primaryOrder: ScenarioOrderInput | null;
}

export function computeRiskScore(customer: {
  fraudFlag: boolean;
  vipStatus: boolean;
  approvedRefundCount: number;
}): number {
  if (customer.fraudFlag) return 95;
  if (customer.approvedRefundCount > 5) return 82;
  if (customer.approvedRefundCount > 2) return 58;
  if (customer.vipStatus) return 8;
  return 22;
}

export function computeScenarioBadge(
  customer: { fraudFlag: boolean; vipStatus: boolean; approvedRefundCount: number },
  order: ScenarioOrderInput | null,
  requestDate = new Date()
): ScenarioBadge {
  if (customer.fraudFlag) {
    return { label: "FRAUD FLAG", variant: "fraud" };
  }
  if (customer.vipStatus) {
    return { label: "VIP", variant: "vip" };
  }
  if (customer.approvedRefundCount > 0) {
    return { label: "REFUNDED", variant: "refunded" };
  }
  if (order?.finalSale) {
    return { label: "FINAL SALE", variant: "final_sale" };
  }
  if (order?.deliveredDate) {
    const days = differenceInDays(requestDate, new Date(order.deliveredDate));
    if (days > REFUND_WINDOW_DAYS) {
      return { label: `${days}d OLD`, variant: "expired" };
    }
    if (order.category.toLowerCase().includes("electronics")) {
      return { label: `${days}d · ELEC`, variant: "electronics" };
    }
    return { label: `${days}d`, variant: "valid" };
  }
  return { label: "VALID", variant: "valid" };
}

export const SCENARIO_BADGE_CLASSES: Record<ScenarioBadgeVariant, string> = {
  refunded: "bg-success/15 text-success border-success/30",
  final_sale: "bg-danger/15 text-danger border-danger/30",
  fraud: "bg-danger/15 text-danger border-danger/30",
  vip: "bg-warning/15 text-warning border-warning/30",
  expired: "bg-warning/15 text-warning border-warning/30",
  electronics: "bg-info/15 text-info border-info/30",
  valid: "bg-secondary text-muted-foreground border-border",
};
