"use client";

import { AgentStreamProvider } from "@/components/providers/AgentStreamProvider";

export function AppProviders({ children }: { children: React.ReactNode }) {
  return <AgentStreamProvider>{children}</AgentStreamProvider>;
}
