"use client";

import Link from "next/link";
import { Bell, Key, Shield, Zap } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

export function SettingsPage() {
  return (
    <div className="p-6">
      <PageHeader
        title="Settings"
        description="Platform configuration and integrations"
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-info" />
              <CardTitle className="text-base">AI Agent</CardTitle>
            </div>
            <CardDescription>LangGraph agent and model configuration</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm text-muted-foreground">Model</label>
              <Input defaultValue="gpt-4o" disabled />
            </div>
            <div>
              <label className="mb-1.5 block text-sm text-muted-foreground">Temperature</label>
              <Input defaultValue="0.2" disabled />
            </div>
            <Badge variant="success">Connected</Badge>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-success" />
              <CardTitle className="text-base">Policy Engine</CardTitle>
            </div>
            <CardDescription>Deterministic refund rules — LLM cannot override</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between rounded-lg border border-border px-4 py-3">
              <span className="text-sm">Active Rules</span>
              <Badge variant="outline">6 rules</Badge>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border px-4 py-3">
              <span className="text-sm">Fraud Auto-Deny</span>
              <Badge variant="success">Enabled</Badge>
            </div>
            <Link href="/policy">
              <Button variant="outline" className="w-full">
                View Policy Engine
              </Button>
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Key className="h-4 w-4 text-warning" />
              <CardTitle className="text-base">API Keys</CardTitle>
            </div>
            <CardDescription>External service credentials</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm text-muted-foreground">OpenAI API Key</label>
              <Input type="password" defaultValue="sk-••••••••••••••••" disabled />
            </div>
            <p className="text-xs text-muted-foreground">
              Configure via environment variables in production.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-base">Notifications</CardTitle>
            </div>
            <CardDescription>Alert preferences for operations team</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {[
              "Fraud flag detected",
              "Manual review required",
              "High-value refund approved",
            ].map((item) => (
              <div
                key={item}
                className="flex items-center justify-between rounded-lg border border-border px-4 py-3"
              >
                <span className="text-sm">{item}</span>
                <Badge variant="success">On</Badge>
              </div>
            ))}
            <Separator />
            <Button variant="outline" className="w-full" disabled>
              Save Preferences
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
