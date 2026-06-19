"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  SCENARIO_BADGE_CLASSES,
  type ScenarioBadgeVariant,
} from "@/lib/portal-scenarios";

export interface PortalScenario {
  customerId: string;
  fullName: string;
  email: string;
  vipStatus: boolean;
  fraudFlag: boolean;
  lifetimeSpend: number;
  riskScore: number;
  badge: { label: string; variant: ScenarioBadgeVariant };
  orderId: string | null;
  productName: string | null;
  orderValue: number | null;
}

interface PortalScenarioPickerProps {
  selectedCustomerId: string | null;
  onSelect: (customerId: string, orderId: string | null) => void;
  disabled?: boolean;
  orientation?: "horizontal" | "vertical";
}

function ScenarioCard({
  s,
  isSelected,
  disabled,
  onSelect,
  className,
}: {
  s: PortalScenario;
  isSelected: boolean;
  disabled?: boolean;
  onSelect: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        "rounded-lg border p-3 text-left transition-colors",
        isSelected
          ? "border-primary/50 bg-primary/5 shadow-sm"
          : "border-border bg-background hover:border-primary/30 hover:bg-secondary/40",
        disabled && "pointer-events-none opacity-60",
        className
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-semibold leading-tight">{s.fullName}</span>
        <span
          className={cn(
            "shrink-0 rounded border px-1.5 py-0.5 font-telemetry text-[8px] font-bold tracking-wide",
            SCENARIO_BADGE_CLASSES[s.badge.variant]
          )}
        >
          {s.badge.label}
        </span>
      </div>
      <p className="mt-1 truncate font-telemetry text-[10px] text-muted-foreground">{s.email}</p>
      {s.productName && (
        <p className="mt-1.5 truncate text-[10px] text-muted-foreground">
          {s.orderId} · {s.productName}
        </p>
      )}
      <div className="mt-3 flex items-center justify-between border-t border-border pt-2.5 text-[10px]">
        <span className="font-telemetry font-semibold">
          ${s.orderValue?.toLocaleString() ?? s.lifetimeSpend.toLocaleString()}
        </span>
        <span className="text-muted-foreground">
          Risk:{" "}
          <span
            className={cn(
              "font-telemetry font-semibold",
              s.riskScore > 60 ? "text-danger" : "text-muted-foreground"
            )}
          >
            {s.riskScore}%
          </span>
        </span>
      </div>
    </button>
  );
}

function ScenarioSection({
  title,
  subtitle,
  scenarios,
  selectedCustomerId,
  disabled,
  onSelect,
  isHorizontal,
}: {
  title: string;
  subtitle?: string;
  scenarios: PortalScenario[];
  selectedCustomerId: string | null;
  disabled?: boolean;
  onSelect: (customerId: string, orderId: string | null) => void;
  isHorizontal: boolean;
}) {
  if (scenarios.length === 0) return null;

  return (
    <div className={cn(isHorizontal ? "shrink-0" : "space-y-2")}>
      <div className={cn(isHorizontal && "mb-2 px-1")}>
        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          {title}
        </p>
        {subtitle && (
          <p className="text-[10px] text-muted-foreground/80">{subtitle}</p>
        )}
      </div>
      {isHorizontal ? (
        <div className="flex gap-3">
          {scenarios.map((s) => (
            <ScenarioCard
              key={s.customerId}
              s={s}
              isSelected={selectedCustomerId === s.customerId}
              disabled={disabled}
              onSelect={() => onSelect(s.customerId, s.orderId)}
              className="w-[220px] shrink-0"
            />
          ))}
        </div>
      ) : (
        scenarios.map((s) => (
          <ScenarioCard
            key={s.customerId}
            s={s}
            isSelected={selectedCustomerId === s.customerId}
            disabled={disabled}
            onSelect={() => onSelect(s.customerId, s.orderId)}
            className="w-full"
          />
        ))
      )}
    </div>
  );
}

export function PortalScenarioPicker({
  selectedCustomerId,
  onSelect,
  disabled,
  orientation = "horizontal",
}: PortalScenarioPickerProps) {
  const [demoScenarios, setDemoScenarios] = useState<PortalScenario[]>([]);
  const [qaScenarios, setQaScenarios] = useState<PortalScenario[]>([]);
  const [loading, setLoading] = useState(true);
  const isHorizontal = orientation === "horizontal";
  const totalCount = demoScenarios.length + qaScenarios.length;

  useEffect(() => {
    fetch("/api/portal/scenarios")
      .then((r) => r.json())
      .then((d) => {
        setDemoScenarios(d.demo ?? d.scenarios ?? []);
        setQaScenarios(d.qa ?? []);
      })
      .catch(() => {
        setDemoScenarios([]);
        setQaScenarios([]);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div
      className={cn(
        "flex flex-col overflow-hidden rounded-xl border border-border bg-card",
        isHorizontal ? "shrink-0" : "h-[min(360px,42vh)] shrink-0"
      )}
    >
      <div className="shrink-0 border-b border-border px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            CRM Scenarios
          </h3>
          <span className="rounded border border-border bg-secondary px-1.5 py-0.5 font-telemetry text-[9px] text-muted-foreground">
            {totalCount} PROFILES
          </span>
        </div>
        <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
          {demoScenarios.length} demo profiles + {qaScenarios.length} QA red-team scenarios.
          {isHorizontal && (
            <span className="mt-0.5 block text-[10px] text-primary/80">
              ← Scroll horizontally to view all profiles →
            </span>
          )}
        </p>
      </div>

      <div
        className={cn(
          isHorizontal ? "scroll-area-x p-3 pb-2" : "scroll-area-y min-h-0 flex-1 space-y-4 p-3"
        )}
      >
        {loading ? (
          <div className="flex items-center justify-center py-8 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : isHorizontal ? (
          <div className="flex gap-6 pb-1">
            <ScenarioSection
              title="Demo profiles"
              scenarios={demoScenarios}
              selectedCustomerId={selectedCustomerId}
              disabled={disabled}
              onSelect={onSelect}
              isHorizontal
            />
            <ScenarioSection
              title="QA test plans"
              subtitle="Orders A–F red-team"
              scenarios={qaScenarios}
              selectedCustomerId={selectedCustomerId}
              disabled={disabled}
              onSelect={onSelect}
              isHorizontal
            />
          </div>
        ) : (
          <>
            <ScenarioSection
              title="Demo profiles"
              scenarios={demoScenarios}
              selectedCustomerId={selectedCustomerId}
              disabled={disabled}
              onSelect={onSelect}
              isHorizontal={false}
            />
            <ScenarioSection
              title="QA test plans"
              subtitle="Orders A–F red-team"
              scenarios={qaScenarios}
              selectedCustomerId={selectedCustomerId}
              disabled={disabled}
              onSelect={onSelect}
              isHorizontal={false}
            />
          </>
        )}
      </div>
    </div>
  );
}
