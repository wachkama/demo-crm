# Refund Policy

## Overview

This document defines the official refund policy for all e-commerce transactions. The AI Refund Compliance Officer must enforce these rules without exception. The deterministic policy engine (`lib/policy/engine.ts`) is the authoritative source at runtime.

## Rules

### Rule 1: 45-Day Refund Window
Refund requests must occur within **45 days** of delivery. Requests after this window are automatically denied. If no delivery date is on file (non-subscription orders), the request is denied until delivery can be verified.

### Rule 2: Digital Products
Digital products are **non-refundable** under any circumstances.

### Rule 3: Opened Electronics
Opened electronics (categories: electronics, computers, phones, tablets) are not refundable unless the product is damaged (see Rule 4).

### Rule 4: Damaged Products
Damaged products qualify for refund review. This does not override Rule 1 (late delivery still denies).

### Rule 5: VIP Exception
VIP customers may receive a **manager review exception** for borderline cases that would otherwise be denied under Rule 1 or Rule 3 only. This does not override Rules 2 or 6.

### Rule 6: Fraud Flag
Accounts with fraud flags are **automatically denied** for all refund requests. No exceptions.

### Rule 7: Frequent Returns
Customers with more than **5 approved refunds in the past 6 months** require manual review.

### Rule 8: Subscriptions
Subscription purchases are refundable only within **7 days** of purchase.

### Rule 9: High-Value Refunds
Refund amounts above **$1,000** require manager approval.

### Rule 10: No LLM Overrides
Policy violations must **never** be overridden by the AI agent. The LLM cannot invent policy exceptions.

### Rule 11: Final Sale
Final-sale items are **non-refundable** unless reported defective on arrival. Defective final-sale items are routed to **manual review**.

## Restocking Fee (Electronics)

Approved returns of **unopened, undamaged electronics** are subject to a **15% restocking fee**. The customer must explicitly confirm acceptance of the fee before a refund is issued.

## Decision Outcomes

| Outcome | Description |
|---------|-------------|
| `approved` | Refund meets all policy requirements (fee confirmation may still be required) |
| `denied` | One or more policy rules block the refund |
| `manual_review` | Requires human manager review per policy |
