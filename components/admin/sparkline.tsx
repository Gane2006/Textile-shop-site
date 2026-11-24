import { cn } from "@/lib/utils"

export function Sparkline({
  values,
  id,
  className,
  stroke = "var(--primary)",
}: {
  values: number[]
  id: string
  className?: string
  stroke?: string
}) {
  const width = 120
  const height = 34
  const pad = 2
  const max = Math.max(1, ...values)
  const min = Math.min(0, ...values)
  const span = max - min || 1
  const step = values.length > 1 ? (width - pad * 2) / (values.length - 1) : 0
  const points = values.map((value, index) => {
    const x = pad + index * step
    const y = height - pad - ((value - min) / span) * (height - pad * 2)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  const line = points.join(" ")
  const area = `${pad},${height - pad} ${line} ${(width - pad).toFixed(1)},${height - pad}`
  const gradientId = `spark-${id.replace(/[^a-zA-Z0-9]/g, "")}`

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={cn("h-8 w-[120px] overflow-visible", className)} role="img" aria-label="Trend over the last 30 days">
      <defs>
        <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={area} fill={`url(#${gradientId})`} />
      <polyline points={line} fill="none" stroke={stroke} strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}
