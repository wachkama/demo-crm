"use client";

import { Search, Bell } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Avatar } from "@/components/ui/avatar";
import { StatusDot } from "@/components/shared/empty-state";
import { useAppStore } from "@/lib/store";

export function TopNav() {
  const sseConnected = useAppStore((s) => s.sseConnected);

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-border bg-card px-6 shadow-[0_1px_0_0_rgba(67,89,113,0.06)]">
      <div className="relative max-w-md flex-1">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <Input
          placeholder="Search customers, sessions, orders..."
          className="h-10 border-transparent bg-background pl-9 shadow-none focus-visible:border-primary/30"
        />
      </div>

      <div className="flex items-center gap-3">
        <div className="hidden items-center gap-2 rounded-lg bg-secondary px-3 py-2 sm:flex">
          <StatusDot status={sseConnected ? "live" : "processing"} />
          <span className="text-xs font-medium text-muted">
            {sseConnected ? "Live" : "Connecting"}
          </span>
        </div>
        <button
          type="button"
          className="relative rounded-lg bg-secondary p-2.5 text-muted transition-colors hover:bg-primary/10 hover:text-primary"
          aria-label="Notifications"
        >
          <Bell className="h-[18px] w-[18px]" />
        </button>
        <Avatar name="Admin User" className="h-9 w-9" />
      </div>
    </header>
  );
}
