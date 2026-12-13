"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import type { Product } from "@/types"
import { ProductRail } from "@/components/storefront/product-rail"

interface DealsCountdownProps {
  products: Product[]
}

/** Returns milliseconds until midnight UTC. */
function msUntilMidnightUTC(): number {
  const now = new Date()
  const midnight = new Date(Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0, 0, 0, 0,
  ))
  return midnight.getTime() - now.getTime()
}

/** Formats milliseconds as HH:MM:SS. Returns null when expired. */
function formatCountdown(ms: number): string | null {
  if (ms <= 0) return null
  const h = Math.floor(ms / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  const s = Math.floor((ms % 60000) / 1000)
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
}

export function DealsCountdown({ products }: DealsCountdownProps) {
  const [timeLeft, setTimeLeft] = useState<string | null>(() =>
    formatCountdown(msUntilMidnightUTC()),
  )
  const sectionRef = useRef<HTMLDivElement>(null)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const tick = useCallback(() => {
    const remaining = msUntilMidnightUTC()
    setTimeLeft(formatCountdown(remaining))
    if (remaining <= 0 && intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }, [])

  useEffect(() => {
    const el = sectionRef.current
    if (!el) return

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          // Start ticking when visible
          tick()
          if (!intervalRef.current) {
            intervalRef.current = setInterval(tick, 1000)
          }
        } else {
          // Stop ticking when not visible
          if (intervalRef.current) {
            clearInterval(intervalRef.current)
            intervalRef.current = null
          }
        }
      },
      { threshold: 0 },
    )

    observer.observe(el)

    return () => {
      observer.disconnect()
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
        intervalRef.current = null
      }
    }
  }, [tick])

  return (
    <div ref={sectionRef}>
      <div className="mb-4 flex items-center gap-3">
        {timeLeft !== null ? (
          <span className="inline-flex items-center gap-2 border border-rule bg-card px-3 py-1.5 text-xs text-foreground">
            <span className="size-1.5 bg-madder" aria-hidden="true" />
            <span>Ends in</span>
            <span className="font-mono tabular-nums" suppressHydrationWarning>
              {timeLeft}
            </span>
          </span>
        ) : (
          <span className="inline-flex items-center border border-rule bg-card px-3 py-1.5 text-xs text-muted-foreground">
            Deal ended
          </span>
        )}
      </div>
      <ProductRail
        products={products}
        ariaLabel="Today's deals"
        autoScroll
        itemClassName="basis-[70%] sm:basis-[40%] md:basis-[30%] lg:basis-[22%]"
      />
    </div>
  )
}
