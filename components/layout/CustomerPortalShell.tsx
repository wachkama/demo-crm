"use client";

import { ShellHeader } from "@/components/layout/PlatformChrome";

export function CustomerPortalShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-background">
      <ShellHeader
        current="portal"
        title="Customer Portal"
        subtitle="Submit & track refund requests"
      />
      <main className="min-h-0 flex-1 overflow-hidden">{children}</main>
    </div>
  );
}
