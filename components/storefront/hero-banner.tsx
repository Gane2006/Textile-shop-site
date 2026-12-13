"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react"

import { cn } from "@/lib/utils"

type Slide = {
  src: string
  alt: string
  kicker: string
  title: string
  description: string
  primary: { label: string; href: string }
  secondary: { label: string; href: string }
}

const SLIDES: Slide[] = [
  {
    src: "/hero-slide-1.jpg",
    alt: "Sri Lakshmi Textiles collection banner showcasing featured fashion styles",
    kicker: "New season · 2026",
    title: "Everyday essentials, measured.",
    description:
      "Fit-first fashion from Jayankondam — per-size fit scores, honest sizing and free exchanges.",
    primary: { label: "Shop new arrivals", href: "/products" },
    secondary: { label: "Explore women", href: "/categories/women" },
  },
  {
    src: "/hero-slide-2.jpg",
    alt: "Sri Lakshmi Textiles collection banner showcasing seasonal fashion arrivals",
    kicker: "The festive edit",
    title: "Crafted for the moments that matter.",
    description:
      "Handpicked traditional and occasion wear, chosen for comfort and made to last.",
    primary: { label: "Shop the edit", href: "/categories/women" },
    secondary: { label: "View all products", href: "/products" },
  },
]

const AUTO_SLIDE_MS = 5000

function lookup(index: number) {
  return String(index + 1).padStart(2, "0")
}

export function HeroBanner() {
  const [activeIndex, setActiveIndex] = React.useState(0)
  const [hovered, setHovered] = React.useState(false)
  const [focusWithin, setFocusWithin] = React.useState(false)
  const [autoplay, setAutoplay] = React.useState(true)
  // Starts false so the server and first client render agree; the effect below
  // corrects it before the first auto-advance tick can fire.
  const [prefersReducedMotion, setPrefersReducedMotion] = React.useState(false)
  const paused = hovered || focusWithin
  const slide = SLIDES[activeIndex]

  React.useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)")
    const update = () => setPrefersReducedMotion(media.matches)
    update()
    media.addEventListener("change", update)
    return () => media.removeEventListener("change", update)
  }, [])

  const goTo = React.useCallback((index: number) => {
    setActiveIndex((index + SLIDES.length) % SLIDES.length)
  }, [])

  const goNext = React.useCallback(() => {
    setActiveIndex((current) => (current + 1) % SLIDES.length)
  }, [])

  const goPrev = React.useCallback(() => {
    setActiveIndex((current) => (current - 1 + SLIDES.length) % SLIDES.length)
  }, [])

  const autoplayActive = autoplay && !paused && !prefersReducedMotion

  React.useEffect(() => {
    if (!autoplay || paused) return
    // Read the live preference so the first tick can never be scheduled during
    // the render that precedes the matchMedia effect.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const timer = window.setInterval(goNext, AUTO_SLIDE_MS)
    return () => window.clearInterval(timer)
  }, [autoplay, paused, prefersReducedMotion, goNext])

  const pauseForInteraction = () => setHovered(true)
  const resume = () => setHovered(false)
  const stopAutoplay = React.useCallback(() => {
    setAutoplay(false)
  }, [])

  function toggleAutoplay() {
    if (autoplay) {
      setAutoplay(false)
      return
    }
    setAutoplay(true)
  }

  return (
    <section
      className="relative isolate animate-fade-in overflow-hidden bg-pattern text-pattern-foreground"
      aria-roledescription="carousel"
      aria-label="Featured collections"
      onMouseEnter={pauseForInteraction}
      onMouseLeave={resume}
      onFocusCapture={() => setFocusWithin(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setFocusWithin(false)
        }
      }}
    >
      <div className="mx-auto w-full max-w-6xl px-4 pb-7 pt-6 sm:px-6 sm:pb-9 sm:pt-8 lg:px-8">
        <div className="flex items-baseline justify-between gap-4 border-b border-pattern-foreground/20 pb-3">
          <p
            key={`kicker-${activeIndex}`}
            className="animate-fade-in flex items-center gap-2 font-nav text-[11px] font-medium uppercase tracking-[0.26em] text-pattern-foreground/80"
          >
            <span aria-hidden="true" className="block h-px w-5 bg-gold" />
            {slide.kicker}
          </p>
          <p className="font-nav text-[11px] tabular-nums tracking-[0.18em] text-pattern-foreground/60">
            Look {lookup(activeIndex)} / {lookup(SLIDES.length - 1)}
          </p>
        </div>

        <div
          key={`copy-${activeIndex}`}
          data-hero-copy
          data-slide={activeIndex}
          className="mt-5 grid items-end gap-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-8"
        >
          <div>
            <h1 className="animate-fade-in-up font-heading text-[2rem] font-medium leading-[1.08] tracking-tight text-balance sm:text-4xl lg:text-5xl">
              {slide.title}
            </h1>
            <p className="stagger-2 mt-2 max-w-xl animate-fade-in text-sm leading-relaxed text-pattern-foreground/70 sm:text-base">
              {slide.description}
            </p>
          </div>

          <div className="stagger-3 flex animate-fade-in flex-wrap items-center gap-2.5">
            <Link
              href={slide.primary.href}
              className="group inline-flex h-11 items-center justify-center gap-2 rounded-none bg-chalk px-6 font-nav text-sm font-medium text-ink transition-colors duration-200 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pattern-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-pattern motion-reduce:transition-none sm:text-base"
            >
              {slide.primary.label}
              <ArrowRight
                className="size-4 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none"
                aria-hidden="true"
              />
            </Link>
            <Link
              href={slide.secondary.href}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-none border border-pattern-foreground/35 px-5 font-nav text-sm font-medium text-pattern-foreground transition-colors duration-200 hover:border-pattern-foreground hover:bg-pattern-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pattern-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-pattern motion-reduce:transition-none"
            >
              {slide.secondary.label}
            </Link>
          </div>
        </div>

        <div className="mt-5 overflow-hidden border border-pattern-foreground/20 bg-chalk sm:mt-6">
          <div
            className="flex transition-transform duration-700 ease-out motion-reduce:transition-none"
            style={{ transform: `translateX(-${activeIndex * 100}%)` }}
          >
            {SLIDES.map((item, index) => (
              <div
                key={item.src}
                className="relative min-w-full"
                role="group"
                aria-roledescription="slide"
                aria-label={`Slide ${index + 1} of ${SLIDES.length}`}
                aria-hidden={index !== activeIndex}
                data-active={index === activeIndex}
              >
                <div className="relative aspect-[1238/832] max-h-[70vh] w-full overflow-hidden">
                  <Image
                    src={item.src}
                    alt={item.alt}
                    fill
                    priority={index === 0}
                    loading="eager"
                    fetchPriority={index === 0 ? "high" : "auto"}
                    quality={90}
                    sizes="(max-width: 1024px) 100vw, 1152px"
                    className={cn(
                      "object-cover object-center",
                      index === activeIndex && "animate-hero-zoom motion-reduce:animate-none",
                    )}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Previous slide"
              onClick={() => {
                stopAutoplay()
                goPrev()
              }}
              className="inline-flex size-11 items-center justify-center border border-pattern-foreground/25 text-pattern-foreground/80 transition-colors hover:border-gold hover:text-pattern-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pattern-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-pattern"
            >
              <ChevronLeft className="size-5" aria-hidden="true" />
            </button>

            <div className="flex items-center" role="group" aria-label="Choose a slide">
              {SLIDES.map((item, index) => {
                const isActive = index === activeIndex
                return (
                  <button
                    key={item.src}
                    type="button"
                    aria-label={`Go to slide ${index + 1}`}
                    aria-current={isActive ? "true" : undefined}
                    onClick={() => {
                      stopAutoplay()
                      goTo(index)
                    }}
                    className="inline-flex size-11 items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pattern-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-pattern"
                  >
                    <span
                      className={cn(
                        "block h-0.5 transition-all duration-300 motion-reduce:transition-none",
                        isActive ? "w-7 bg-gold" : "w-4 bg-pattern-foreground/40",
                      )}
                    />
                  </button>
                )
              })}
            </div>

            <button
              type="button"
              aria-label="Next slide"
              onClick={() => {
                stopAutoplay()
                goNext()
              }}
              className="inline-flex size-11 items-center justify-center border border-pattern-foreground/25 text-pattern-foreground/80 transition-colors hover:border-gold hover:text-pattern-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pattern-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-pattern"
            >
              <ChevronRight className="size-5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center gap-3">
            <p className="hidden text-xs text-pattern-foreground/70 sm:block">
              {prefersReducedMotion
                ? "Autoplay off (reduced motion)"
                : autoplay
                  ? paused
                    ? "Paused while interacting"
                    : "Auto-advances every 5 seconds"
                  : "Autoplay paused"}
            </p>
            {!prefersReducedMotion && (
              <button
                type="button"
                onClick={toggleAutoplay}
                aria-label={autoplay ? "Pause slideshow" : "Play slideshow"}
                className="inline-flex size-11 items-center justify-center border border-pattern-foreground/25 text-pattern-foreground/80 transition-colors hover:border-gold hover:text-pattern-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pattern-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-pattern"
              >
                {autoplay ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
              </button>
            )}
          </div>
        </div>
      </div>

      <p className="sr-only" aria-live={autoplayActive ? "off" : "polite"}>
        Showing slide {activeIndex + 1} of {SLIDES.length}: {slide.title}
      </p>
    </section>
  )
}
