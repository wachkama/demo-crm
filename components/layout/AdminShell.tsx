"use client";

import { ShellHeader } from "@/components/layout/PlatformChrome";

export function AdminShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-background">
      <ShellHeader
        current="admin"
        title="Admin Analytics"
        subtitle="KPIs, fraud detection & refund trends"
      />
      <main className="min-h-0 flex-1 overflow-hidden">{children}</main>
    </div>
  );
}
