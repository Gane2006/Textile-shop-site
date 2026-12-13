"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

/**
 * Restrained scroll reveal.
 *
 * SSR renders content fully visible so no-JS users and crawlers never see a
 * blank section. On the client we only arm the reveal for elements that are
 * still below the fold and when reduced motion is not requested.
 */
export function Reveal({
  children,
  className,
  delay = 0,
}: {
  children: React.ReactNode
  className?: string
  delay?: number
}) {
  const ref = React.useRef<HTMLDivElement>(null)
  const [armed, setArmed] = React.useState(false)
  const [visible, setVisible] = React.useState(false)

  React.useEffect(() => {
    const el = ref.current
    if (!el) return

    const media = window.matchMedia("(prefers-reduced-motion: reduce)")
    const onScreen = el.getBoundingClientRect().top < window.innerHeight * 0.92

    if (media.matches || onScreen) {
      setVisible(true)
      return
    }

    setArmed(true)

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        setVisible(true)
        observer.disconnect()
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    )
    observer.observe(el)

    const onChange = () => {
      if (media.matches) {
        setVisible(true)
        observer.disconnect()
      }
    }
    media.addEventListener("change", onChange)

    return () => {
      observer.disconnect()
      media.removeEventListener("change", onChange)
    }
  }, [])

  return (
    <div
      ref={ref}
      data-reveal
      data-revealed={visible ? "true" : "false"}
      data-reveal-armed={armed ? "true" : "false"}
      className={cn(
        armed && !visible && "translate-y-4 opacity-0",
        armed &&
          "transition-[opacity,transform] duration-700 ease-out motion-reduce:translate-y-0 motion-reduce:opacity-100 motion-reduce:transition-none",
        visible && "translate-y-0 opacity-100",
        className,
      )}
      style={armed && delay ? { transitionDelay: `${delay}ms` } : undefined}
    >
      {children}
    </div>
  )
}
