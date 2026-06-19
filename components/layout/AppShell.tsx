"use client";

import { Sidebar } from "@/components/layout/Sidebar";
import { TopNav } from "@/components/layout/TopNav";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <Sidebar />
      <div className="pl-[var(--sidebar-width)]">
        <TopNav />
        <main className="min-h-[calc(100vh-4rem)] motion-safe:scroll-smooth">{children}</main>
      </div>
    </div>
  );
}
