"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Search,
  ChevronLeft,
  ChevronRight,
  Users,
  Crown,
  ShieldAlert,
  ArrowUpDown,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { AnimatedCounter, FadeIn } from "@/components/shared/motion";
import { CustomerDetailPanel } from "@/components/crm/CustomerDetailPanel";
import { PageHeader } from "@/components/layout/PageHeader";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

type Filter = "all" | "vip" | "fraud";

interface CustomerRow {
  id: string;
  fullName: string;
  email: string;
  vipStatus: boolean;
  fraudFlag: boolean;
  lifetimeSpend: number;
  totalOrders: number;
  accountAgeMonths: number;
  refundCount: number;
}

interface CustomerDetail extends CustomerRow {
  orders: { id: string; productName: string; orderValue?: number }[];
  refundHistory: {
    approved: boolean;
    reason: string;
    amount: number;
    date: string;
  }[];
}

interface Stats {
  total: number;
  vip: number;
  fraud: number;
  avgLifetimeSpend: number;
}

function FilterPill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        active
          ? "border-primary/30 bg-primary/10 text-primary"
          : "border-border text-muted hover:border-primary/20 hover:bg-secondary hover:text-foreground"
      )}
    >
      {children}
    </button>
  );
}

export function CrmWorkspace() {
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [sortBy, setSortBy] = useState("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<CustomerDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    fetch("/api/customers/stats")
      .then((r) => r.json())
      .then(setStats)
      .catch(() => {});
  }, []);

  const load = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      limit: "15",
      sortBy,
      sortDir,
      ...(search ? { search } : {}),
      ...(filter === "vip" ? { vip: "true" } : {}),
      ...(filter === "fraud" ? { fraud: "true" } : {}),
    });
    fetch(`/api/customers?${params}`)
      .then((r) => r.json())
      .then((d) => {
        setCustomers(d.customers ?? []);
        setTotalPages(d.pagination?.totalPages ?? 1);
        setTotal(d.pagination?.total ?? 0);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [page, search, sortBy, sortDir, filter]);

  useEffect(() => {
    load();
  }, [load]);

  function selectCustomer(id: string) {
    setSelectedId(id);
    setDetailLoading(true);
    setDetail(null);
    fetch(`/api/customers/${id}`)
      .then((r) => r.json())
      .then((d) => setDetail(d.customer))
      .catch(() => setDetail(null))
      .finally(() => setDetailLoading(false));
  }

  function toggleSort(col: string) {
    if (sortBy === col) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortBy(col);
      setSortDir("asc");
    }
  }

  const sortIcon = (col: string) =>
    sortBy === col ? (sortDir === "asc" ? " ↑" : " ↓") : "";

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col">
      <div className="border-b border-border px-6 py-4">
        <PageHeader
          title="CRM"
          description="Customer relationship management and refund session launcher"
        />
      </div>

      {/* Stats bar */}
      <div className="grid shrink-0 grid-cols-2 gap-6 border-b border-border px-6 py-4 sm:grid-cols-4">
        {[
          { label: "Total Customers", value: stats?.total ?? 0 },
          { label: "VIP Accounts", value: stats?.vip ?? 0 },
          { label: "Fraud Flagged", value: stats?.fraud ?? 0, danger: true },
          { label: "Avg Lifetime Value", value: stats?.avgLifetimeSpend ?? 0, prefix: "$" },
        ].map((s, i) => (
          <FadeIn key={s.label} delay={i * 0.04}>
            <div className="rounded-xl border border-border bg-card px-4 py-3">
              <p className="text-[10px] text-muted">{s.label}</p>
              <p
                className={cn(
                  "font-telemetry text-lg font-semibold",
                  s.danger && "text-danger"
                )}
              >
                {s.prefix}
                <AnimatedCounter value={s.value} />
              </p>
            </div>
          </FadeIn>
        ))}
      </div>

      {/* Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-border px-4 py-3 lg:px-6">
        <div className="relative min-w-[200px] flex-1 max-w-md">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <Input
            placeholder="Search by name, email, or ID..."
            className="h-9 pl-8 text-sm"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <FilterPill active={filter === "all"} onClick={() => setFilter("all")}>
            All
          </FilterPill>
          <FilterPill active={filter === "vip"} onClick={() => setFilter("vip")}>
            <Crown className="mr-1 inline h-3 w-3" />
            VIP
          </FilterPill>
          <FilterPill active={filter === "fraud"} onClick={() => setFilter("fraud")}>
            <ShieldAlert className="mr-1 inline h-3 w-3" />
            Fraud
          </FilterPill>
        </div>
        <p className="ml-auto hidden font-telemetry text-[11px] text-muted sm:block">
          {total} customers
        </p>
      </div>

      {/* Master-detail */}
      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-auto">
            {loading ? (
              <div className="space-y-1 p-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : customers.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No customers found"
                description="Try a different search term or clear your filters."
              />
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 z-10 border-b border-border bg-background">
                  <tr>
                    {[
                      ["name", "Customer"],
                      ["id", "ID"],
                      [null, "Status"],
                      ["spend", "LTV"],
                      ["orders", "Orders"],
                      [null, "Refunds"],
                    ].map(([key, label]) => (
                      <th
                        key={label}
                        className={cn(
                          "px-4 py-2.5 text-xs font-medium text-muted",
                          key && "cursor-pointer select-none hover:text-foreground"
                        )}
                        onClick={() => key && toggleSort(key)}
                      >
                        <span className="inline-flex items-center gap-1">
                          {label}
                          {key && sortBy === key && (
                            <ArrowUpDown className="h-3 w-3 opacity-50" />
                          )}
                          {key && sortIcon(key)}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {customers.map((c) => (
                    <tr
                      key={c.id}
                      onClick={() => selectCustomer(c.id)}
                      className={cn(
                        "cursor-pointer border-b border-border transition-colors hover:bg-secondary/60",
                        selectedId === c.id && "bg-info/5 hover:bg-info/5"
                      )}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar name={c.fullName} className="h-8 w-8 text-[10px]" />
                          <div className="min-w-0">
                            <p className="truncate font-medium">{c.fullName}</p>
                            <p className="truncate text-xs text-muted">{c.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-telemetry text-xs text-muted">{c.id}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {c.vipStatus && (
                            <Badge variant="warning" className="text-[10px]">
                              VIP
                            </Badge>
                          )}
                          {c.fraudFlag ? (
                            <Badge variant="destructive" className="text-[10px]">
                              Fraud
                            </Badge>
                          ) : (
                            !c.vipStatus && (
                              <Badge variant="outline" className="text-[10px]">
                                Standard
                              </Badge>
                            )
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-telemetry">
                        ${c.lifetimeSpend.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 font-telemetry">{c.totalOrders}</td>
                      <td className="px-4 py-3 font-telemetry text-muted">{c.refundCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="flex shrink-0 items-center justify-between border-t border-border px-4 py-2">
            <p className="text-xs text-muted">
              Page {page} of {totalPages}
            </p>
            <div className="flex gap-1">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>

        <div className="hidden w-[340px] shrink-0 xl:block">
          <CustomerDetailPanel customer={detail} loading={detailLoading} />
        </div>
      </div>

      {/* Mobile detail sheet */}
      <div className="xl:hidden">
        <Sheet
          open={!!selectedId}
          onClose={() => {
            setSelectedId(null);
            setDetail(null);
          }}
          title={detail?.fullName ?? "Customer"}
          className="max-w-full"
        >
          <CustomerDetailPanel customer={detail} loading={detailLoading} embedded />
        </Sheet>
      </div>
    </div>
  );
}
