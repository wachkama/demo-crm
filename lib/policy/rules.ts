export type RuleStatus = "pass" | "fail" | "manual_review";

export interface PolicyRuleDefinition {
  id: string;
  number: number;
  title: string;
  description: string;
}

export const POLICY_RULES: PolicyRuleDefinition[] = [
  {
    id: "rule-1",
    number: 1,
    title: "45-Day Refund Window",
    description: "Refund requests must occur within 45 days of delivery.",
  },
  {
    id: "rule-2",
    number: 2,
    title: "Digital Goods Restriction",
    description: "Digital products are non-refundable under any circumstances.",
  },
  {
    id: "rule-3",
    number: 3,
    title: "Opened Electronics",
    description: "Opened electronics are not refundable unless damaged.",
  },
  {
    id: "rule-4",
    number: 4,
    title: "Damaged Products",
    description: "Damaged products qualify for refund review.",
  },
  {
    id: "rule-5",
    number: 5,
    title: "VIP Exception",
    description: "VIP customers may receive manager review on borderline cases.",
  },
  {
    id: "rule-6",
    number: 6,
    title: "Fraud Flag",
    description: "Accounts with fraud flags are automatically denied.",
  },
  {
    id: "rule-7",
    number: 7,
    title: "Frequent Returns",
    description: "More than 5 refunds in 6 months requires manual review.",
  },
  {
    id: "rule-8",
    number: 8,
    title: "Subscription Window",
    description: "Subscriptions refundable only within 7 days of purchase.",
  },
  {
    id: "rule-9",
    number: 9,
    title: "High-Value Refunds",
    description: "Refund amounts above $1,000 require manager approval.",
  },
  {
    id: "rule-10",
    number: 10,
    title: "No LLM Overrides",
    description: "Policy violations must never be overridden by the AI agent.",
  },
  {
    id: "rule-11",
    number: 11,
    title: "Final Sale",
    description: "Final-sale items are non-refundable unless reported defective on arrival.",
  },
];

export function ruleNumberToId(num: number): string {
  return `rule-${num}`;
}
