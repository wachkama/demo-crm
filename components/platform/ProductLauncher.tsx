"use client";

import Link from "next/link";
import { ArrowRight, MessageSquare, GitBranch, BarChart3, Users } from "lucide-react";
import { FadeIn } from "@/components/shared/motion";
import { PLATFORM, INTERFACES } from "@/lib/platform";

const ICONS = {
  portal: MessageSquare,
  crm: Users,
  ops: GitBranch,
  admin: BarChart3,
} as const;

export function ProductLauncher() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 py-16">
      <FadeIn>
        <div className="mb-12 text-center">
          <p className="font-telemetry mb-2 text-xs text-muted">{PLATFORM.tagline}</p>
          <h1 className="font-ui mb-3 text-3xl font-semibold tracking-tight">{PLATFORM.name}</h1>
          <p className="mx-auto max-w-lg text-sm text-muted">
            Four purpose-built products — customer portal, CRM, agent ops, and executive
            analytics — connected by one real-time AI compliance pipeline.
          </p>
        </div>
      </FadeIn>

      <div className="grid w-full max-w-5xl gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {INTERFACES.map((iface, i) => {
          const Icon = ICONS[iface.id];
          return (
            <FadeIn key={iface.id} delay={i * 0.06}>
              <Link href={iface.href} className="group block h-full">
                <div className="surface-card surface-card-hover flex h-full flex-col p-5 transition-all hover:border-primary/20">
                  <div className="materio-icon-box-primary mb-3 h-10 w-10">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h2 className="font-ui mb-1 text-sm font-semibold">{iface.title}</h2>
                  <p className="mb-1 font-telemetry text-[10px] text-info">{iface.subtitle}</p>
                  <p className="mb-4 flex-1 text-xs leading-relaxed text-muted">
                    {iface.description}
                  </p>
                  <div className="flex items-center justify-between">
                    <span className="font-telemetry text-[10px] text-muted">{iface.audience}</span>
                    <span className="flex items-center gap-1 text-xs text-primary transition-colors group-hover:text-primary/80">
                      Open
                      <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </div>
              </Link>
            </FadeIn>
          );
        })}
      </div>

      <FadeIn delay={0.3}>
        <p className="mt-10 text-center text-xs text-muted">
          Demo flow: find a customer in{" "}
          <Link href="/crm" className="text-info hover:underline">
            CRM
          </Link>
          , start a refund in{" "}
          <Link href="/portal" className="text-info hover:underline">
            Portal
          </Link>
          , watch traces in{" "}
          <Link href="/ops" className="text-info hover:underline">
            Ops
          </Link>
        </p>
      </FadeIn>
    </div>
  );
}
