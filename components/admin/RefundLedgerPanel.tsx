"use client";

import { useEffect, useState } from "react";
import { ShieldCheck, ShieldAlert, Hash } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { FadeIn } from "@/components/shared/motion";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface LedgerEntry {
  id: number;
  sessionId: string;
  customerId: string;
  orderId: string;
  amount: number;
  decision: string;
  rulesTriggered: string[];
  idempotencyKey: string;
  prevHash: string;
  hash: string;
  createdAt: string;
}

interface LedgerData {
  chainValid: boolean;
  brokenAt: number | null;
  count: number;
  entries: LedgerEntry[];
}

export function RefundLedgerPanel() {
  const [data, setData] = useState<LedgerData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = () =>
      fetch("/api/ledger")
        .then((r) => r.json())
        .then(setData)
        .catch(() => {})
        .finally(() => setLoading(false));
    load();
    const interval = setInterval(load, 10000);
    return () => clearInterval(interval);
  }, []);

  const totalIssued = data?.entries.reduce((sum, e) => sum + e.amount, 0) ?? 0;

  return (
    <div className="p-6">
      <PageHeader
        title="Refund Ledger"
        description="Append-only, hash-chained record of every issued refund"
      />

      <div className="grid gap-6 sm:grid-cols-3">
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)
        ) : (
          <>
            <FadeIn>
              <Card>
                <CardContent className="p-6">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-sm font-medium text-muted">Chain Integrity</p>
                      <p
                        className={`mt-2 text-2xl font-semibold ${
                          data?.chainValid ? "text-success" : "text-danger"
                        }`}
                      >
                        {data?.chainValid ? "Verified" : "Tampered"}
                      </p>
                      {!data?.chainValid && data?.brokenAt != null && (
                        <p className="mt-1 text-xs text-danger">Broken at entry #{data.brokenAt}</p>
                      )}
                    </div>
                    <div
                      className={
                        data?.chainValid
                          ? "materio-icon-box-success h-11 w-11"
                          : "materio-icon-box-danger h-11 w-11"
                      }
                    >
                      {data?.chainValid ? (
                        <ShieldCheck className="h-5 w-5" />
                      ) : (
                        <ShieldAlert className="h-5 w-5" />
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </FadeIn>

            <FadeIn delay={0.05}>
              <Card>
                <CardContent className="p-6">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-sm font-medium text-muted">Refunds Issued</p>
                      <p className="mt-2 text-2xl font-semibold text-foreground">{data?.count ?? 0}</p>
                    </div>
                    <div className="materio-icon-box-primary h-11 w-11">
                      <Hash className="h-5 w-5" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </FadeIn>

            <FadeIn delay={0.1}>
              <Card>
                <CardContent className="p-6">
                  <p className="text-sm font-medium text-muted">Total Disbursed</p>
                  <p className="mt-2 font-telemetry text-2xl font-semibold text-foreground">
                    ${totalIssued.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                </CardContent>
              </Card>
            </FadeIn>
          </>
        )}
      </div>

      <Card className="mt-6">
        <CardContent className="p-0">
          {loading ? (
            <div className="space-y-2 p-6">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-10 rounded-lg" />
              ))}
            </div>
          ) : (data?.entries.length ?? 0) === 0 ? (
            <p className="px-6 py-16 text-center text-sm text-muted">
              No refunds issued yet. Approved requests in the Customer Portal are recorded here.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Order</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Rules</TableHead>
                  <TableHead>Hash</TableHead>
                  <TableHead>Issued</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.entries.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="font-telemetry text-muted">{e.id}</TableCell>
                    <TableCell className="font-medium">{e.customerId}</TableCell>
                    <TableCell className="font-telemetry">{e.orderId}</TableCell>
                    <TableCell className="font-telemetry">
                      ${e.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {e.rulesTriggered.map((r) => (
                          <Badge key={r} variant="outline">
                            {r}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell
                      className="font-telemetry text-xs text-muted"
                      title={`hash: ${e.hash}\nprev: ${e.prevHash}`}
                    >
                      {e.hash.slice(0, 10)}…
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {new Date(e.createdAt).toLocaleString()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
