import Link from "next/link"
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react"

import { cn } from "@/lib/utils"
import { Sparkline } from "./sparkline"

export function StatCard({
  label,
  value,
  detail,
  deltaPercent,
  deltaLabel = "vs prior 30 days",
  sparkline,
  sparkId,
  href,
  tone = "default",
  invertDelta = false,
}: {
  label: string
  value: string
  detail?: string
  deltaPercent?: number | null
  deltaLabel?: string
  sparkline?: number[]
  sparkId: string
  href?: string
  tone?: "default" | "warning"
  /** Set for metrics where a decrease is the good outcome (e.g. refund rate). */
  invertDelta?: boolean
}) {
  const positive = deltaPercent !== undefined && deltaPercent !== null && deltaPercent >= 0
  const DeltaIcon = deltaPercent === undefined || deltaPercent === null ? Minus : positive ? ArrowUpRight : ArrowDownRight
  const content = (
    <div
      className={cn(
        "flex h-full flex-col justify-between rounded-xl bg-card p-4 ring-1 ring-foreground/10 transition-colors",
        href && "hover:ring-primary/40",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        {tone === "warning" && <span className="size-2 rounded-full bg-warning" aria-hidden="true" />}
      </div>
      <div className="mt-3 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p data-admin-number className="font-heading text-2xl leading-none font-semibold tracking-tight sm:text-[28px]">
            {value}
          </p>
          {detail && <p className="mt-1.5 truncate text-[11px] text-muted-foreground">{detail}</p>}
          {deltaPercent !== undefined && deltaPercent !== null && (
            <p className={cn("mt-2 flex items-center gap-1 text-[11px]", (invertDelta ? !positive : positive) ? "text-success" : "text-destructive")}>
              <DeltaIcon className="size-3" aria-hidden="true" />
              <span data-admin-number>{Math.abs(deltaPercent).toFixed(1)}%</span>
              <span className="text-muted-foreground">{deltaLabel}</span>
            </p>
          )}
        </div>
        {sparkline && sparkline.length > 0 && (
          <Sparkline values={sparkline} id={sparkId} className="hidden shrink-0 sm:block" />
        )}
      </div>
    </div>
  )

  return href ? <Link href={href} className="block h-full rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{content}</Link> : content
}
