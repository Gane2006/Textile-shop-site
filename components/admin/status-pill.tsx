import { cn } from "@/lib/utils"

const toneByStatus: Record<string, string> = {
  paid: "bg-success/15 text-success",
  delivered: "bg-success/15 text-success",
  completed: "bg-success/15 text-success",
  approved: "bg-success/15 text-success",
  sent: "bg-success/15 text-success",
  active: "bg-success/15 text-success",
  processed: "bg-success/15 text-success",
  processing: "bg-chart-2/15 text-chart-2",
  shipped: "bg-chart-2/15 text-chart-2",
  in_transit: "bg-chart-2/15 text-chart-2",
  received: "bg-chart-2/15 text-chart-2",
  requested: "bg-warning/20 text-warning-foreground",
  pending: "bg-warning/20 text-warning-foreground",
  queued: "bg-warning/20 text-warning-foreground",
  draft: "bg-muted text-muted-foreground",
  cancelled: "bg-destructive/10 text-destructive",
  refunded: "bg-destructive/10 text-destructive",
  failed: "bg-destructive/10 text-destructive",
  denied: "bg-destructive/10 text-destructive",
  rejected: "bg-destructive/10 text-destructive",
  unsubscribed: "bg-muted text-muted-foreground",
  customer: "bg-muted text-muted-foreground",
  staff: "bg-chart-2/15 text-chart-2",
  admin: "bg-primary/15 text-primary",
}

export function StatusPill({ status, label }: { status: string; label?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        toneByStatus[status.toLowerCase()] ?? "bg-muted text-muted-foreground",
      )}
    >
      {label ?? status.replaceAll("_", " ")}
    </span>
  )
}
