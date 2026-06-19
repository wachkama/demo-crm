import {
  LayoutDashboard,
  MessageSquare,
  GitBranch,
  Users,
  Shield,
  BarChart3,
  Settings,
  BookLock,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  description?: string;
}

export interface NavSection {
  title?: string;
  items: NavItem[];
}

export const SIDEBAR_SECTIONS: NavSection[] = [
  {
    items: [{ href: "/dashboard", label: "Dashboard", icon: LayoutDashboard }],
  },
  {
    title: "Workspace",
    items: [
      {
        href: "/portal",
        label: "Customer Portal",
        icon: MessageSquare,
        description: "Chat, voice, and session-scoped agent reasoning",
      },
      {
        href: "/ops",
        label: "Agent Operations",
        icon: GitBranch,
        description: "Live traces, session monitor, human intervene",
      },
      { href: "/crm", label: "CRM", icon: Users, description: "Customer profiles and orders" },
    ],
  },
  {
    title: "Management",
    items: [
      {
        href: "/admin",
        label: "Admin Console",
        icon: ShieldCheck,
        description: "Analytics KPIs + live agent reasoning",
      },
      {
        href: "/policy",
        label: "Policy Engine",
        icon: Shield,
        description: "45-day rules catalog and violation stats",
      },
      {
        href: "/analytics",
        label: "Analytics",
        icon: BarChart3,
        description: "Refund trends and decision distribution",
      },
      { href: "/ledger", label: "Refund Ledger", icon: BookLock, description: "Immutable hash-chained refunds" },
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

export const SIDEBAR_NAV: NavItem[] = SIDEBAR_SECTIONS.flatMap((section) => section.items);

export const APP_NAME = "RefundAI";
