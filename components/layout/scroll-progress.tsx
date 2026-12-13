"use client"

import * as React from "react"

/**
 * Thin reading-progress line pinned to the top of the storefront.
 * Decorative: hidden from assistive tech, pointer events pass through, and it
 * writes transforms directly to the DOM so scrolling stays cheap.
 */
export function ScrollProgress() {
  const barRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    const bar = barRef.current
    if (!bar) return

    let frame = 0

    const update = () => {
      frame = 0
      const scrollable = document.documentElement.scrollHeight - window.innerHeight
      const progress = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0
      bar.style.transform = `scaleX(${progress})`
      bar.style.opacity = progress > 0.004 ? "1" : "0"
    }

    const schedule = () => {
      if (frame) return
      frame = window.requestAnimationFrame(update)
    }

    update()
    window.addEventListener("scroll", schedule, { passive: true })
    window.addEventListener("resize", schedule)
    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      window.removeEventListener("scroll", schedule)
      window.removeEventListener("resize", schedule)
    }
  }, [])

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[55] h-0.5"
    >
      <div
        ref={barRef}
        data-scroll-progress
        className="h-full w-full origin-left scale-x-0 bg-madder opacity-0 transition-opacity duration-200 motion-reduce:transition-none"
      />
    </div>
  )
}
