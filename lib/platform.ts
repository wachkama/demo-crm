export const PLATFORM = {
  name: "RefundAI",
  tagline: "AI Refund Compliance Platform",
} as const;

export type InterfaceId = "portal" | "crm" | "ops" | "admin";

export const INTERFACES = [
  {
    id: "portal" as const,
    href: "/portal",
    title: "Customer Portal",
    subtitle: "Self-service refund requests",
    description:
      "Customers submit refund requests through a conversational AI interface with instant policy decisions.",
    audience: "End customers",
  },
  {
    id: "crm" as const,
    href: "/crm",
    title: "CRM Workspace",
    subtitle: "Customer 360 & support",
    description:
      "Support teams search customers, review orders and refund history, and launch AI-assisted refund sessions.",
    audience: "Support & success teams",
  },
  {
    id: "ops" as const,
    href: "/ops",
    title: "Agent Operations Center",
    subtitle: "Live reasoning & traces",
    description:
      "Engineering teams monitor LangGraph execution, tool calls, and policy evaluation in real time.",
    audience: "AI / Ops engineers",
  },
  {
    id: "admin" as const,
    href: "/admin",
    title: "Admin Analytics",
    subtitle: "Executive reporting",
    description:
      "Leadership tracks refund trends, approval rates, fraud detection, and policy compliance metrics.",
    audience: "Admins & executives",
  },
];
