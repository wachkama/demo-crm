"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { ChevronDown } from "lucide-react";

interface AccordionContextValue {
  openItems: Set<string>;
  toggle: (id: string) => void;
}

const AccordionContext = React.createContext<AccordionContextValue | null>(null);

export function Accordion({
  children,
  className,
  defaultOpen = [],
}: {
  children: React.ReactNode;
  className?: string;
  defaultOpen?: string[];
}) {
  const [openItems, setOpenItems] = React.useState(new Set(defaultOpen));
  const toggle = React.useCallback((id: string) => {
    setOpenItems((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  return (
    <AccordionContext.Provider value={{ openItems, toggle }}>
      <div className={cn("space-y-2", className)}>{children}</div>
    </AccordionContext.Provider>
  );
}

export function AccordionItem({
  id,
  children,
  className,
}: {
  id: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("surface-card overflow-hidden", className)} data-accordion-id={id}>
      {children}
    </div>
  );
}

export function AccordionTrigger({
  id,
  children,
  className,
}: {
  id: string;
  children: React.ReactNode;
  className?: string;
}) {
  const ctx = React.useContext(AccordionContext);
  if (!ctx) throw new Error("AccordionTrigger must be inside Accordion");
  const open = ctx.openItems.has(id);

  return (
    <button
      type="button"
      onClick={() => ctx.toggle(id)}
      className={cn(
        "flex w-full items-center justify-between px-4 py-3 text-left text-sm transition-colors hover:bg-secondary/60",
        className
      )}
    >
      {children}
      <ChevronDown
        className={cn("h-4 w-4 text-muted transition-transform duration-200", open && "rotate-180")}
      />
    </button>
  );
}

export function AccordionContent({
  id,
  children,
  className,
}: {
  id: string;
  children: React.ReactNode;
  className?: string;
}) {
  const ctx = React.useContext(AccordionContext);
  if (!ctx) throw new Error("AccordionContent must be inside Accordion");
  if (!ctx.openItems.has(id)) return null;

  return (
    <div className={cn("border-t border-border px-4 py-3 animate-fadeIn", className)}>
      {children}
    </div>
  );
}
