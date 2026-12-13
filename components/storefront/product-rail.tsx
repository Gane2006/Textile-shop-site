"use client"

import * as React from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"

import type { Product } from "@/types"
import { cn } from "@/lib/utils"
import { ProductCard } from "@/components/storefront/product-card"

type ProductRailProps = {
  products: Product[]
  ariaLabel: string
  autoScroll?: boolean
  /** Visible card basis; keeps layout stable and avoids page overflow. */
  itemClassName?: string
}

export function ProductRail({
  products,
  ariaLabel,
  autoScroll = false,
  itemClassName = "basis-[72%] sm:basis-[42%] lg:basis-[24%] xl:basis-[19%]",
}: ProductRailProps) {
  const railRef = React.useRef<HTMLDivElement>(null)
  const [hovered, setHovered] = React.useState(false)
  const [focusWithin, setFocusWithin] = React.useState(false)
  const [manualPaused, setManualPaused] = React.useState(false)
  const [interacting, setInteracting] = React.useState(false)
  const [canPrev, setCanPrev] = React.useState(false)
  const [canNext, setCanNext] = React.useState(false)
  const [prefersReducedMotion, setPrefersReducedMotion] = React.useState(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  )
  const [inView, setInView] = React.useState(false)
  const dragState = React.useRef<{ x: number; left: number; active: boolean } | null>(null)
  const didDrag = React.useRef(false)

  const updateEdges = React.useCallback(() => {
    const rail = railRef.current
    if (!rail) return
    const max = rail.scrollWidth - rail.clientWidth
    setCanPrev(rail.scrollLeft > 8)
    setCanNext(rail.scrollLeft < max - 8)
  }, [])

  React.useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)")
    const update = () => setPrefersReducedMotion(media.matches)
    update()
    media.addEventListener("change", update)
    return () => media.removeEventListener("change", update)
  }, [])

  React.useEffect(() => {
    updateEdges()
    const rail = railRef.current
    if (!rail) return
    const onScroll = () => updateEdges()
    rail.addEventListener("scroll", onScroll, { passive: true })
    const ro = new ResizeObserver(updateEdges)
    ro.observe(rail)
    const io = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.15 },
    )
    io.observe(rail)
    return () => {
      rail.removeEventListener("scroll", onScroll)
      ro.disconnect()
      io.disconnect()
    }
  }, [updateEdges, products.length])

  // Stagger the cards the first time a below-the-fold rail comes into view.
  // DOM attributes drive the CSS so no extra React state or render is needed.
  React.useEffect(() => {
    const rail = railRef.current
    if (!rail) return

    const media = window.matchMedia("(prefers-reduced-motion: reduce)")
    const reveal = () => {
      rail.dataset.railRevealed = "true"
    }

    let observer: IntersectionObserver | undefined
    if (media.matches || rail.getBoundingClientRect().top < window.innerHeight * 0.92) {
      reveal()
    } else {
      rail.dataset.railArmed = "true"
      observer = new IntersectionObserver(
        ([entry]) => {
          if (!entry.isIntersecting) return
          reveal()
          observer?.disconnect()
        },
        { rootMargin: "0px 0px -6% 0px", threshold: 0.12 },
      )
      observer.observe(rail)
    }

    const onChange = () => {
      if (media.matches) reveal()
    }
    media.addEventListener("change", onChange)

    return () => {
      media.removeEventListener("change", onChange)
      observer?.disconnect()
    }
  }, [])

  const scrollByCard = React.useCallback((direction: 1 | -1) => {
    const rail = railRef.current
    if (!rail) return
    const first = rail.querySelector<HTMLElement>("[data-rail-item]")
    const gap = 16
    const amount = (first?.offsetWidth ?? rail.clientWidth * 0.8) + gap
    rail.scrollBy({ left: direction * amount, behavior: prefersReducedMotion ? "auto" : "smooth" })
  }, [prefersReducedMotion])

  React.useEffect(() => {
    if (!autoScroll || prefersReducedMotion || hovered || focusWithin || manualPaused || interacting || !inView) return
    const rail = railRef.current
    if (!rail) return

    let timer: number | undefined
    const tick = () => {
      const max = rail.scrollWidth - rail.clientWidth
      if (max <= 8) return
      if (rail.scrollLeft >= max - 8) {
        rail.scrollTo({ left: 0, behavior: prefersReducedMotion ? "auto" : "smooth" })
      } else {
        scrollByCard(1)
      }
    }

    const start = () => {
      if (document.hidden) return
      timer = window.setInterval(tick, 3200)
    }
    const stop = () => {
      if (timer) window.clearInterval(timer)
      timer = undefined
    }
    const onVisibility = () => {
      stop()
      if (!document.hidden) start()
    }

    start()
    document.addEventListener("visibilitychange", onVisibility)
    return () => {
      stop()
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [autoScroll, prefersReducedMotion, hovered, focusWithin, manualPaused, interacting, inView, scrollByCard])

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse") return
    const rail = railRef.current
    if (!rail) return
    didDrag.current = false
    dragState.current = { x: event.clientX, left: rail.scrollLeft, active: false }
  }
  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const rail = railRef.current
    const state = dragState.current
    if (!rail || !state) return
    const dx = event.clientX - state.x
    if (Math.abs(dx) > 6) {
      state.active = true
      didDrag.current = true
      setInteracting(true)
      rail.setPointerCapture(event.pointerId)
      rail.scrollLeft = state.left - dx
    }
  }
  function onPointerUp() {
    dragState.current = null
    window.setTimeout(() => setInteracting(false), 120)
  }

  if (products.length === 0) return null

  return (
    <div
      className="group/rail"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocusWithin(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocusWithin(false)
      }}
    >
      <div className="mb-3 flex justify-end gap-2">
        <button
          type="button"
          aria-label={`Scroll ${ariaLabel} left`}
          onClick={() => {
            setManualPaused(true)
            scrollByCard(-1)
          }}
          disabled={!canPrev}
          className="inline-flex size-11 items-center justify-center border border-rule bg-card text-foreground transition-colors hover:border-foreground/30 hover:bg-muted disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label={`Scroll ${ariaLabel} right`}
          onClick={() => {
            setManualPaused(true)
            scrollByCard(1)
          }}
          disabled={!canNext}
          className="inline-flex size-11 items-center justify-center border border-rule bg-card text-foreground transition-colors hover:border-foreground/30 hover:bg-muted disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div
        ref={railRef}
        role="group"
        aria-label={ariaLabel}
        aria-roledescription="carousel"
        data-rail
        tabIndex={0}
        className={cn(
          "flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 scroll-smooth [scrollbar-width:thin] motion-reduce:scroll-auto sm:gap-4",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          interacting ? "cursor-grabbing select-none" : "cursor-grab",
        )}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDragStart={(event) => event.preventDefault()}
        onClickCapture={(event) => {
          if (!didDrag.current) return
          event.preventDefault()
          event.stopPropagation()
          didDrag.current = false
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowRight") { event.preventDefault(); setManualPaused(true); scrollByCard(1) }
          if (event.key === "ArrowLeft") { event.preventDefault(); setManualPaused(true); scrollByCard(-1) }
        }}
      >
        {products.map((product, index) => (
          <div
            key={product.id}
            data-rail-item
            data-product-id={product.id}
            data-featured={index === 0 ? "true" : undefined}
            className={cn("min-w-0 shrink-0 snap-start", itemClassName)}
            style={{ "--rail-index": Math.min(index, 6) } as React.CSSProperties}
          >
            <ProductCard
              product={product}
              imageSizes="(max-width: 639px) 88vw, (max-width: 1023px) 54vw, 34vw"
            />
          </div>
        ))}
      </div>
    </div>
  )
}
