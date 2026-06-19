"use client";

import { ShellHeader } from "@/components/layout/PlatformChrome";

export function CrmShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-background">
      <ShellHeader
        current="crm"
        title="CRM Workspace"
        subtitle="Customer records, orders & refund history"
      />
      <main className="min-h-0 flex-1 overflow-hidden">{children}</main>
    </div>
  );
}
