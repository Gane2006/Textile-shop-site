"use client"

import { cn } from "@/lib/utils"

export type LinePoint = { label: string; value: number; formattedValue: string }

export function RevenueLineChart({
  data,
  height = 200,
  className,
}: {
  data: LinePoint[]
  height?: number
  className?: string
}) {
  if (data.length === 0) {
    return (
      <div className="flex h-[180px] items-center justify-center rounded-xl border border-dashed border-border text-xs text-muted-foreground">
        No revenue data in the selected range.
      </div>
    )
  }

  const max = Math.max(1, ...data.map((d) => d.value))
  const padX = 4
  const padY = 8
  const w = 100 - padX * 2
  const h = 100 - padY * 2

  const points = data.map((d, i) => {
    const x = data.length === 1 ? 50 : padX + (i / (data.length - 1)) * w
    const y = padY + h - (d.value / max) * h
    return { ...d, x, y }
  })

  const polyline = points.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ")
  const area = `${points[0]!.x.toFixed(2)},${(padY + h).toFixed(2)} ${polyline} ${points[points.length - 1]!.x.toFixed(2)},${(padY + h).toFixed(2)}`

  return (
    <div className={cn("w-full", className)}>
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="w-full overflow-visible"
        style={{ height }}
        role="img"
        aria-label="Daily revenue line chart"
      >
        {[0.25, 0.5, 0.75, 1].map((r) => (
          <line
            key={r}
            x1={padX}
            x2={100 - padX}
            y1={padY + h * (1 - r)}
            y2={padY + h * (1 - r)}
            stroke="var(--border)"
            strokeWidth="0.3"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <polygon points={area} fill="var(--primary)" opacity="0.12" />
        <polyline
          fill="none"
          stroke="var(--primary)"
          strokeWidth="1.6"
          vectorEffect="non-scaling-stroke"
          points={polyline}
        />
        {points.map((p, idx) => (
          <circle
            key={`${p.label}-${idx}`}
            cx={p.x}
            cy={p.y}
            r="1.3"
            fill="var(--primary)"
          >
            <title>{`${p.label}: ${p.formattedValue}`}</title>
          </circle>
        ))}
      </svg>
      <div className="mt-2 flex justify-between text-[11px] text-muted-foreground">
        <span>{data[0]?.label}</span>
        {data.length > 2 && <span>{data[Math.floor(data.length / 2)]?.label}</span>}
        <span>{data[data.length - 1]?.label}</span>
      </div>
    </div>
  )
}

export type HorizontalBarItem = {
  id: string
  label: string
  sublabel?: string
  value: number
  formattedValue: string
}

export function HorizontalBarComparison({
  items,
  emptyLabel = "No data available.",
  accentClass = "bg-primary",
}: {
  items: HorizontalBarItem[]
  emptyLabel?: string
  accentClass?: string
}) {
  if (items.length === 0) {
    return (
      <div className="flex h-[160px] items-center justify-center rounded-xl border border-dashed border-border text-xs text-muted-foreground">
        {emptyLabel}
      </div>
    )
  }

  const max = Math.max(1, ...items.map((i) => i.value))

  return (
    <div className="space-y-2.5">
      {items.map((item) => {
        const widthPct = Math.max(2, Math.round((item.value / max) * 100))
        return (
          <div key={item.id} className="space-y-1">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="truncate font-medium text-foreground">
                {item.label}
                {item.sublabel && (
                  <span className="ml-1.5 font-normal text-muted-foreground">({item.sublabel})</span>
                )}
              </span>
              <span className="shrink-0 font-mono tabular-nums text-foreground">
                {item.formattedValue}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={cn("h-full rounded-full transition-all duration-300", accentClass)}
                style={{ width: `${widthPct}%` }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}
