"use client";

import Link from "next/link";
import {
  MessageSquare,
  GitBranch,
  BarChart3,
  ArrowLeft,
  Users,
} from "lucide-react";
import { PLATFORM, INTERFACES, type InterfaceId } from "@/lib/platform";
import { cn } from "@/lib/utils";

const INTERFACE_ICONS: Record<InterfaceId, typeof MessageSquare> = {
  portal: MessageSquare,
  crm: Users,
  ops: GitBranch,
  admin: BarChart3,
};

export function InterfaceSwitcher({ current }: { current: InterfaceId }) {
  return (
    <div className="hidden items-center gap-0.5 rounded-md border border-border bg-card p-0.5 md:flex">
      {INTERFACES.map((iface) => {
        const Icon = INTERFACE_ICONS[iface.id];
        const active = current === iface.id;
        const short =
          iface.id === "portal"
            ? "Portal"
            : iface.id === "crm"
              ? "CRM"
              : iface.id === "ops"
                ? "Ops"
                : "Admin";
        return (
          <Link
            key={iface.id}
            href={iface.href}
            className={cn(
              "flex items-center gap-1 rounded px-2 py-1 text-[10px] font-medium transition-colors",
              active
                ? "bg-primary text-primary-foreground"
                : "text-muted hover:bg-secondary hover:text-foreground"
            )}
            title={iface.title}
          >
            <Icon className="h-3 w-3" />
            <span className="hidden xl:inline">{short}</span>
          </Link>
        );
      })}
    </div>
  );
}

interface ShellHeaderProps {
  current: InterfaceId;
  title: string;
  subtitle: string;
  badge?: React.ReactNode;
}

export function ShellHeader({ current, title, subtitle, badge }: ShellHeaderProps) {
  const iface = INTERFACES.find((i) => i.id === current)!;

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-card px-4 shadow-[0_1px_0_0_rgba(67,89,113,0.06)]">
      <div className="flex min-w-0 items-center gap-3">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 text-muted transition-colors hover:text-foreground"
          title="Back to platform"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span className="hidden font-telemetry text-[10px] sm:inline">{PLATFORM.name}</span>
        </Link>
        <div className="h-4 w-px shrink-0 bg-border" />
        <div className="min-w-0">
          <p className="truncate font-ui text-sm font-medium leading-none">{title}</p>
          <p className="truncate font-telemetry text-[10px] text-muted">{subtitle}</p>
        </div>
        {badge}
      </div>

      <InterfaceSwitcher current={current} />

      <div className="hidden shrink-0 sm:block">
        <span className="rounded-md border border-border px-2 py-0.5 font-telemetry text-[10px] text-muted">
          {iface.audience}
        </span>
      </div>
    </header>
  );
}
