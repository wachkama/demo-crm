import { type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
        <Icon className="h-5 w-5 text-primary" />
      </div>
      <h3 className="font-ui mb-1 text-sm font-medium text-foreground">{title}</h3>
      <p className="font-ui mb-6 max-w-sm text-xs text-muted">{description}</p>
      {actionLabel && onAction && (
        <Button variant="secondary" size="sm" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export function StatusDot({
  status = "idle",
  className,
}: {
  status?: "idle" | "live" | "processing" | "error";
  className?: string;
}) {
  const colors = {
    idle: "bg-muted",
    live: "bg-success animate-pulse-dot",
    processing: "bg-info animate-pulse-dot",
    error: "bg-danger",
  };

  return (
    <span
      className={`inline-block h-2 w-2 rounded-full ${colors[status]} ${className ?? ""}`}
    />
  );
}
