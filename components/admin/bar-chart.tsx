import { cn } from "@/lib/utils"

export type BarPoint = { label: string; value: number; title?: string }

export function BarChart({
  data,
  className,
  color = "var(--primary)",
  height = 180,
}: {
  data: BarPoint[]
  className?: string
  color?: string
  height?: number
}) {
  const max = Math.max(1, ...data.map((point) => point.value))
  const barWidth = 100 / Math.max(1, data.length)

  return (
    <div className={cn("w-full", className)}>
      <svg
        viewBox={`0 0 100 ${height / 2}`}
        preserveAspectRatio="none"
        className="w-full"
        style={{ height }}
        role="img"
        aria-label="Daily revenue for the last 30 days"
      >
        {[0.25, 0.5, 0.75].map((ratio) => (
          <line
            key={ratio}
            x1="0"
            x2="100"
            y1={(height / 2) * ratio}
            y2={(height / 2) * ratio}
            stroke="var(--border)"
            strokeWidth="0.2"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {data.map((point, index) => {
          const barHeight = (point.value / max) * (height / 2 - 6)
          return (
            <rect
              key={`${point.label}-${index}`}
              x={index * barWidth + barWidth * 0.14}
              y={height / 2 - barHeight}
              width={barWidth * 0.72}
              height={Math.max(point.value > 0 ? 1.2 : 0, barHeight)}
              rx="0.8"
              fill={color}
              opacity={point.value > 0 ? 0.9 : 0}
            >
              <title>{point.title ?? `${point.label}: ${point.value}`}</title>
            </rect>
          )
        })}
      </svg>
      <div className="mt-2 flex justify-between text-[10px] text-muted-foreground">
        <span>{data[0]?.label}</span>
        <span>{data[Math.floor(data.length / 2)]?.label}</span>
        <span>{data[data.length - 1]?.label}</span>
      </div>
    </div>
  )
}
