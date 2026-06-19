import { cn } from "@/lib/utils";

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: "default" | "success" | "destructive" | "warning" | "outline" | "info" | "live";
}

export function Badge({ className, variant = "default", ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
        {
          default: "bg-primary/10 text-primary",
          success: "bg-success/10 text-success",
          destructive: "bg-danger/10 text-danger",
          warning: "bg-warning/10 text-warning",
          info: "bg-info/10 text-info",
          outline: "border border-border bg-card text-muted",
          live: "bg-success/10 text-success animate-pulse",
        }[variant],
        className
      )}
      {...props}
    />
  );
}
