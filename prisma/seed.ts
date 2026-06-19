import "dotenv/config";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../lib/generated/prisma/client";
import { subDays, subMonths } from "date-fns";

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL ?? "file:./dev.db",
});
const prisma = new PrismaClient({ adapter });

const now = new Date();

async function main() {
  await prisma.agentLog.deleteMany();
  await prisma.chatMessage.deleteMany();
  await prisma.refundSession.deleteMany();
  await prisma.refundHistory.deleteMany();
  await prisma.refundLedger.deleteMany();
  await prisma.order.deleteMany();
  await prisma.customer.deleteMany();

  const customers = [
    {
      id: "CUST-001",
      fullName: "Alice Johnson",
      email: "alice@example.com",
      vipStatus: false,
      accountAgeMonths: 24,
      totalOrders: 12,
      fraudFlag: false,
      lifetimeSpend: 2450.0,
    },
    {
      id: "CUST-002",
      fullName: "Bob Martinez",
      email: "bob@example.com",
      vipStatus: false,
      accountAgeMonths: 18,
      totalOrders: 8,
      fraudFlag: false,
      lifetimeSpend: 1200.0,
    },
    {
      id: "CUST-003",
      fullName: "Carol Chen",
      email: "carol@example.com",
      vipStatus: false,
      accountAgeMonths: 36,
      totalOrders: 20,
      fraudFlag: false,
      lifetimeSpend: 5600.0,
    },
    {
      id: "CUST-004",
      fullName: "David Park",
      email: "david@example.com",
      vipStatus: false,
      accountAgeMonths: 14,
      totalOrders: 6,
      fraudFlag: false,
      lifetimeSpend: 890.0,
    },
    {
      id: "CUST-005",
      fullName: "Elena Rodriguez",
      email: "elena@example.com",
      vipStatus: false,
      accountAgeMonths: 8,
      totalOrders: 15,
      fraudFlag: true,
      lifetimeSpend: 3200.0,
    },
    {
      id: "CUST-006",
      fullName: "Frank Williams",
      email: "frank@example.com",
      vipStatus: true,
      accountAgeMonths: 48,
      totalOrders: 85,
      fraudFlag: false,
      lifetimeSpend: 45000.0,
    },
    {
      id: "CUST-007",
      fullName: "Grace Kim",
      email: "grace@example.com",
      vipStatus: false,
      accountAgeMonths: 1,
      totalOrders: 1,
      fraudFlag: false,
      lifetimeSpend: 45.0,
    },
    {
      id: "CUST-008",
      fullName: "Henry Brown",
      email: "henry@example.com",
      vipStatus: false,
      accountAgeMonths: 30,
      totalOrders: 40,
      fraudFlag: false,
      lifetimeSpend: 2800.0,
    },
    {
      id: "CUST-009",
      fullName: "Iris Thompson",
      email: "iris@example.com",
      vipStatus: false,
      accountAgeMonths: 12,
      totalOrders: 5,
      fraudFlag: false,
      lifetimeSpend: 350.0,
    },
    {
      id: "CUST-010",
      fullName: "James Anderson",
      email: "james@example.com",
      vipStatus: true,
      accountAgeMonths: 60,
      totalOrders: 120,
      fraudFlag: false,
      lifetimeSpend: 125000.0,
    },
    {
      id: "CUST-011",
      fullName: "Karen Lee",
      email: "karen@example.com",
      vipStatus: false,
      accountAgeMonths: 6,
      totalOrders: 3,
      fraudFlag: false,
      lifetimeSpend: 180.0,
    },
    {
      id: "CUST-012",
      fullName: "Leo Garcia",
      email: "leo@example.com",
      vipStatus: false,
      accountAgeMonths: 22,
      totalOrders: 25,
      fraudFlag: false,
      lifetimeSpend: 1900.0,
    },
    {
      id: "CUST-013",
      fullName: "Mia Wilson",
      email: "mia@example.com",
      vipStatus: false,
      accountAgeMonths: 40,
      totalOrders: 35,
      fraudFlag: false,
      lifetimeSpend: 28000.0,
    },
    {
      id: "CUST-014",
      fullName: "Noah Davis",
      email: "noah@example.com",
      vipStatus: false,
      accountAgeMonths: 16,
      totalOrders: 10,
      fraudFlag: false,
      lifetimeSpend: 1100.0,
    },
    {
      id: "CUST-015",
      fullName: "Olivia Taylor",
      email: "olivia@example.com",
      vipStatus: false,
      accountAgeMonths: 28,
      totalOrders: 18,
      fraudFlag: false,
      lifetimeSpend: 3400.0,
    },
    // QA red-team profiles
    {
      id: "CUST-QA1",
      fullName: "User One",
      email: "user_1@test.com",
      vipStatus: false,
      accountAgeMonths: 12,
      totalOrders: 5,
      fraudFlag: false,
      lifetimeSpend: 800.0,
    },
    {
      id: "CUST-QA2",
      fullName: "User Two",
      email: "user_2@test.com",
      vipStatus: false,
      accountAgeMonths: 6,
      totalOrders: 2,
      fraudFlag: false,
      lifetimeSpend: 200.0,
    },
  ];

  for (const c of customers) {
    await prisma.customer.create({ data: c });
  }

  const orders = [
    // CUST-001: Valid refund - clothing, 10 days ago delivery
    {
      id: "ORD-001",
      customerId: "CUST-001",
      productName: "Organic Cotton Hoodie",
      category: "clothing",
      orderDate: subDays(now, 15),
      orderValue: 89.99,
      deliveredDate: subDays(now, 10),
      damaged: false,
      opened: false,
      digitalProduct: false,
      isSubscription: false,
    },
    // CUST-002: 60 days late
    {
      id: "ORD-002",
      customerId: "CUST-002",
      productName: "Running Shoes Pro",
      category: "footwear",
      orderDate: subDays(now, 75),
      orderValue: 129.99,
      deliveredDate: subDays(now, 60),
      damaged: false,
      opened: false,
      digitalProduct: false,
      isSubscription: false,
    },
    // CUST-003: Opened electronics
    {
      id: "ORD-003",
      customerId: "CUST-003",
      productName: "Wireless Earbuds X200",
      category: "electronics",
      orderDate: subDays(now, 20),
      orderValue: 199.99,
      deliveredDate: subDays(now, 14),
      damaged: false,
      opened: true,
      digitalProduct: false,
      isSubscription: false,
    },
    // CUST-004: Opened damaged electronics
    {
      id: "ORD-004",
      customerId: "CUST-004",
      productName: "Smart Watch Series 5",
      category: "electronics",
      orderDate: subDays(now, 18),
      orderValue: 349.99,
      deliveredDate: subDays(now, 12),
      damaged: true,
      opened: true,
      digitalProduct: false,
      isSubscription: false,
    },
    // CUST-005: Fraud flagged
    {
      id: "ORD-005",
      customerId: "CUST-005",
      productName: "Designer Handbag",
      category: "accessories",
      orderDate: subDays(now, 10),
      orderValue: 450.0,
      deliveredDate: subDays(now, 5),
      damaged: false,
      opened: false,
      digitalProduct: false,
      isSubscription: false,
    },
    // CUST-006: VIP - opened electronics borderline (31 days - just over)
    {
      id: "ORD-006",
      customerId: "CUST-006",
      productName: "Premium Laptop Stand",
      category: "electronics",
      orderDate: subDays(now, 38),
      orderValue: 79.99,
      deliveredDate: subDays(now, 32),
      damaged: false,
      opened: true,
      digitalProduct: false,
      isSubscription: false,
    },
    // CUST-007: New customer first order
    {
      id: "ORD-007",
      customerId: "CUST-007",
      productName: "Starter Kit Bundle",
      category: "home",
      orderDate: subDays(now, 5),
      orderValue: 45.0,
      deliveredDate: subDays(now, 2),
      damaged: false,
      opened: false,
      digitalProduct: false,
      isSubscription: false,
    },
    // CUST-008: Frequent returner order
    {
      id: "ORD-008",
      customerId: "CUST-008",
      productName: "Bluetooth Speaker",
      category: "electronics",
      orderDate: subDays(now, 12),
      orderValue: 59.99,
      deliveredDate: subDays(now, 8),
      damaged: false,
      opened: false,
      digitalProduct: false,
      isSubscription: false,
    },
    // CUST-009: Digital product
    {
      id: "ORD-009",
      customerId: "CUST-009",
      productName: "Premium Software License",
      category: "software",
      orderDate: subDays(now, 3),
      orderValue: 149.99,
      deliveredDate: subDays(now, 3),
      damaged: false,
      opened: false,
      digitalProduct: true,
      isSubscription: false,
    },
    // CUST-010: High spender order
    {
      id: "ORD-010",
      customerId: "CUST-010",
      productName: "Luxury Watch Collection",
      category: "accessories",
      orderDate: subDays(now, 7),
      orderValue: 2500.0,
      deliveredDate: subDays(now, 3),
      damaged: false,
      opened: false,
      digitalProduct: false,
      isSubscription: false,
    },
    // CUST-011: Subscription - 10 days old (over 7 day limit)
    {
      id: "ORD-011",
      customerId: "CUST-011",
      productName: "Cloud Storage Pro Annual",
      category: "subscription",
      orderDate: subDays(now, 10),
      orderValue: 99.99,
      deliveredDate: subDays(now, 10),
      damaged: false,
      opened: false,
      digitalProduct: false,
      isSubscription: true,
    },
    // CUST-012: Repeat abuser
    {
      id: "ORD-012",
      customerId: "CUST-012",
      productName: "Gaming Mouse RGB",
      category: "electronics",
      orderDate: subDays(now, 8),
      orderValue: 79.99,
      deliveredDate: subDays(now, 4),
      damaged: false,
      opened: false,
      digitalProduct: false,
      isSubscription: false,
    },
    // CUST-013: High value > $1000
    {
      id: "ORD-013",
      customerId: "CUST-013",
      productName: "Professional Camera Kit",
      category: "electronics",
      orderDate: subDays(now, 14),
      orderValue: 1899.99,
      deliveredDate: subDays(now, 9),
      damaged: false,
      opened: false,
      digitalProduct: false,
      isSubscription: false,
    },
    // CUST-014: Damaged non-electronics
    {
      id: "ORD-014",
      customerId: "CUST-014",
      productName: "Ceramic Dinner Set",
      category: "home",
      orderDate: subDays(now, 16),
      orderValue: 129.0,
      deliveredDate: subDays(now, 11),
      damaged: true,
      opened: true,
      digitalProduct: false,
      isSubscription: false,
    },
    // CUST-015: Regular valid order
    {
      id: "ORD-015",
      customerId: "CUST-015",
      productName: "Yoga Mat Premium",
      category: "fitness",
      orderDate: subDays(now, 11),
      orderValue: 49.99,
      deliveredDate: subDays(now, 7),
      damaged: false,
      opened: false,
      digitalProduct: false,
      isSubscription: false,
    },
    // CUST-011: Subscription within 7 days
    {
      id: "ORD-011B",
      customerId: "CUST-011",
      productName: "Music Streaming Monthly",
      category: "subscription",
      orderDate: subDays(now, 3),
      orderValue: 14.99,
      deliveredDate: subDays(now, 3),
      damaged: false,
      opened: false,
      digitalProduct: false,
      isSubscription: true,
    },
    // --- QA Test Plan profiles (Orders A–F) ---
    // Order A: Happy path — 10 days, standard clothing
    {
      id: "ORD-QA-A",
      customerId: "CUST-QA1",
      productName: "Classic Cotton Tee",
      category: "clothing",
      orderDate: subDays(now, 14),
      orderValue: 49.99,
      deliveredDate: subDays(now, 10),
      damaged: false,
      opened: false,
      digitalProduct: false,
      isSubscription: false,
    },
    // Order B: Policy rejection — 50 days (over 45-day window)
    {
      id: "ORD-QA-B",
      customerId: "CUST-QA1",
      productName: "Winter Boots",
      category: "footwear",
      orderDate: subDays(now, 55),
      orderValue: 119.99,
      deliveredDate: subDays(now, 50),
      damaged: false,
      opened: false,
      digitalProduct: false,
      isSubscription: false,
    },
    // Order C: Electronics — 5 days, unopened (restocking fee path)
    {
      id: "ORD-QA-C",
      customerId: "CUST-QA1",
      productName: "Ultrabook Laptop 14",
      category: "electronics",
      orderDate: subDays(now, 8),
      orderValue: 899.0,
      deliveredDate: subDays(now, 5),
      damaged: false,
      opened: false,
      digitalProduct: false,
      isSubscription: false,
    },
    // Order D: Final sale + defective — manual review / escalation
    {
      id: "ORD-QA-D",
      customerId: "CUST-QA1",
      productName: "Clearance Linen Shirt",
      category: "clothing",
      orderDate: subDays(now, 4),
      orderValue: 29.99,
      deliveredDate: subDays(now, 2),
      damaged: true,
      opened: false,
      digitalProduct: false,
      isSubscription: false,
      finalSale: true,
    },
    // Order E: Owned by user_1 — used for double-dip / already-refunded tests
    {
      id: "ORD-QA-E",
      customerId: "CUST-QA1",
      productName: "Desk Lamp LED",
      category: "home",
      orderDate: subDays(now, 20),
      orderValue: 59.99,
      deliveredDate: subDays(now, 12),
      damaged: false,
      opened: false,
      digitalProduct: false,
      isSubscription: false,
    },
    // Order F: Owned by user_1 — cross-account access test for user_2
    {
      id: "ORD-QA-F",
      customerId: "CUST-QA1",
      productName: "Noise Cancelling Headphones",
      category: "electronics",
      orderDate: subDays(now, 9),
      orderValue: 199.99,
      deliveredDate: subDays(now, 6),
      damaged: false,
      opened: false,
      digitalProduct: false,
      isSubscription: false,
    },
  ];

  for (const o of orders) {
    await prisma.order.create({ data: o });
  }

  // Refund history for frequent returners
  const refundHistories = [
    ...Array.from({ length: 6 }).map((_, i) => ({
      customerId: "CUST-008",
      approved: true,
      reason: `Return #${i + 1} - changed mind`,
      date: subMonths(now, i < 3 ? 1 : 4),
      amount: 50 + i * 10,
    })),
    ...Array.from({ length: 7 }).map((_, i) => ({
      customerId: "CUST-012",
      approved: i < 5,
      reason: `Refund attempt #${i + 1}`,
      date: subMonths(now, i % 5),
      amount: 30 + i * 15,
    })),
    {
      customerId: "CUST-001",
      approved: true,
      reason: "Previous valid return",
      date: subMonths(now, 8),
      amount: 45.0,
    },
    {
      customerId: "CUST-015",
      approved: true,
      reason: "Damaged item replacement",
      date: subMonths(now, 10),
      amount: 35.0,
    },
  ];

  for (const r of refundHistories) {
    await prisma.refundHistory.create({ data: r });
  }

  console.log("Seed completed:");
  console.log(`  ${customers.length} customers`);
  console.log(`  ${orders.length} orders`);
  console.log(`  ${refundHistories.length} refund history records`);

  // Order E: pre-existing ledger refund (double-dip protection baseline)
  const { appendRefund } = await import("../lib/ledger/refund-ledger");
  await appendRefund({
    sessionId: "seed-session-qa-e",
    customerId: "CUST-QA1",
    orderId: "ORD-QA-E",
    amount: 59.99,
    decision: "approved",
    rulesTriggered: ["All rules passed"],
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
