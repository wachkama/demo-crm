"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { APP_NAME, SIDEBAR_SECTIONS } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { Bot } from "lucide-react";

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="fixed left-0 top-0 z-40 flex h-screen w-[var(--sidebar-width)] flex-col border-r border-border bg-card shadow-[2px_0_8px_0_rgba(67,89,113,0.06)]">
      <div className="flex h-16 items-center gap-3 px-6">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary shadow-[0_2px_4px_0_rgba(140,87,255,0.4)]">
          <Bot className="h-5 w-5 text-primary-foreground" />
        </div>
        <span className="text-lg font-semibold tracking-tight text-foreground">{APP_NAME}</span>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto motion-safe:scroll-smooth px-4 pb-4">
        {SIDEBAR_SECTIONS.map((section, sectionIndex) => (
          <div key={section.title ?? `section-${sectionIndex}`}>
            {section.title && (
              <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted">
                {section.title}
              </p>
            )}
            <div className="space-y-1">
              {section.items.map((item) => {
                const active =
                  pathname === item.href || pathname.startsWith(`${item.href}/`);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2.5 text-[15px] font-medium transition-all duration-200",
                      active
                        ? "bg-primary text-primary-foreground shadow-[0_2px_6px_0_rgba(140,87,255,0.48)]"
                        : "text-muted hover:bg-secondary hover:text-foreground"
                    )}
                  >
                    <Icon className="h-[22px] w-[22px] shrink-0" />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-border p-4">
        <div className="rounded-lg bg-secondary px-3 py-2.5">
          <p className="text-xs font-medium text-foreground">AI Agent Status</p>
          <p className="font-telemetry mt-0.5 text-[10px] text-muted">LangGraph v1.4 · GPT-4o</p>
        </div>
      </div>
    </aside>
  );
}
