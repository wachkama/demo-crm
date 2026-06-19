"use client";

import Link from "next/link";
import {
  MessageSquare,
  Mail,
  Package,
  RotateCcw,
  ShieldAlert,
  Crown,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { AnimatedCounter } from "@/components/shared/motion";

interface CustomerDetail {
  id: string;
  fullName: string;
  email: string;
  vipStatus: boolean;
  fraudFlag: boolean;
  lifetimeSpend: number;
  totalOrders: number;
  accountAgeMonths: number;
  orders: { id: string; productName: string; orderValue?: number }[];
  refundHistory: {
    approved: boolean;
    reason: string;
    amount: number;
    date: string;
  }[];
}

export function CustomerDetailPanel({
  customer,
  loading,
  embedded = false,
}: {
  customer: CustomerDetail | null;
  loading: boolean;
  embedded?: boolean;
}) {
  const panelClass = embedded
    ? "flex h-full flex-col bg-card"
    : "flex h-full flex-col border-l border-border bg-card";
  if (loading) {
    return (
      <div className={`${panelClass} p-5`}>
        <Skeleton className="mb-4 h-12 w-12 rounded-full" />
        <Skeleton className="mb-2 h-5 w-40" />
        <Skeleton className="mb-6 h-4 w-56" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  if (!customer) {
    return (
      <div className={`${panelClass} items-center justify-center p-8 text-center`}>
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-border">
          <Mail className="h-5 w-5 text-muted" />
        </div>
        <p className="font-ui text-sm font-medium">Select a customer</p>
        <p className="mt-1 max-w-[200px] text-xs text-muted">
          Click a row to view their full profile, orders, and refund history.
        </p>
      </div>
    );
  }

  const approvedRefunds = customer.refundHistory.filter((r) => r.approved).length;

  return (
    <div className={panelClass}>
      <ScrollArea className="flex-1" viewportClassName="p-5">
        <div className="mb-5 flex items-start gap-3">
          <Avatar name={customer.fullName} className="h-11 w-11 text-sm" />
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-ui text-base font-semibold">{customer.fullName}</h2>
            <p className="truncate text-xs text-muted">{customer.email}</p>
            <p className="font-telemetry mt-0.5 text-[11px] text-muted">{customer.id}</p>
          </div>
        </div>

        <div className="mb-5 flex flex-wrap gap-1.5">
          {customer.vipStatus && (
            <Badge variant="warning" className="gap-1">
              <Crown className="h-3 w-3" />
              VIP
            </Badge>
          )}
          {customer.fraudFlag ? (
            <Badge variant="destructive" className="gap-1">
              <ShieldAlert className="h-3 w-3" />
              Fraud Flag
            </Badge>
          ) : (
            <Badge variant="success">Clear</Badge>
          )}
        </div>

        <Link href={`/portal?customerId=${customer.id}`}>
          <Button className="mb-5 w-full gap-2" size="sm">
            <MessageSquare className="h-4 w-4" />
            Start Refund Session
            <ExternalLink className="ml-auto h-3 w-3 opacity-60" />
          </Button>
        </Link>

        <div className="mb-5 grid grid-cols-2 gap-2">
          {[
            { label: "Lifetime Spend", value: `$${customer.lifetimeSpend.toLocaleString()}` },
            { label: "Orders", value: String(customer.totalOrders) },
            { label: "Account Age", value: `${customer.accountAgeMonths} mo` },
            { label: "Refunds", value: String(customer.refundHistory.length) },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-md border border-border bg-background px-3 py-2"
            >
              <p className="text-[10px] text-muted">{stat.label}</p>
              <p className="font-telemetry text-sm font-medium">{stat.value}</p>
            </div>
          ))}
        </div>

        <Separator className="mb-4" />

        <div className="mb-5">
          <div className="mb-2 flex items-center gap-2">
            <Package className="h-3.5 w-3.5 text-muted" />
            <h3 className="text-xs font-semibold">Orders</h3>
            <span className="font-telemetry text-[10px] text-muted">
              {customer.orders.length}
            </span>
          </div>
          <div className="space-y-1.5">
            {customer.orders.length === 0 ? (
              <p className="text-xs text-muted">No orders on file.</p>
            ) : (
              customer.orders.slice(0, 5).map((o) => (
                <div
                  key={o.id}
                  className="rounded-md border border-border px-3 py-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-telemetry text-[10px] text-info">{o.id}</span>
                    {o.orderValue != null && (
                      <span className="font-telemetry text-muted">
                        ${o.orderValue.toLocaleString()}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-foreground/80">{o.productName}</p>
                </div>
              ))
            )}
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center gap-2">
            <RotateCcw className="h-3.5 w-3.5 text-muted" />
            <h3 className="text-xs font-semibold">Refund History</h3>
            <span className="font-telemetry text-[10px] text-muted">
              {approvedRefunds}/{customer.refundHistory.length} approved
            </span>
          </div>
          <div className="space-y-1.5">
            {customer.refundHistory.length === 0 ? (
              <p className="text-xs text-muted">No prior refunds.</p>
            ) : (
              customer.refundHistory.map((r, i) => (
                <div
                  key={i}
                  className="flex items-start justify-between gap-2 rounded-md border border-border px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate">{r.reason}</p>
                    <p className="mt-0.5 text-[10px] text-muted" suppressHydrationWarning>
                      {new Date(r.date).toLocaleDateString()}
                    </p>
                  </div>
                  <Badge variant={r.approved ? "success" : "destructive"}>
                    ${r.amount}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </div>
      </ScrollArea>
    </div>
  );
}
