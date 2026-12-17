"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react"

import { cn } from "@/lib/utils"

type Slide = {
  src: string
  alt: string
  title: string
  primary: { label: string; href: string }
  secondary: { label: string; href: string }
}

const SLIDES: Slide[] = [
  {
    src: "/hero-slide-1.jpg",
    alt: "Sri Lakshmi Textiles collection banner showcasing featured fashion styles",
    title: "Everyday essentials, measured.",
    primary: { label: "Shop new arrivals", href: "/products" },
    secondary: { label: "Explore women", href: "/categories/women" },
  },
  {
    src: "/hero-slide-2.jpg",
    alt: "Sri Lakshmi Textiles collection banner showcasing seasonal fashion arrivals",
    title: "Crafted for the moments that matter.",
    primary: { label: "Shop the edit", href: "/categories/women" },
    secondary: { label: "View all products", href: "/products" },
  },
]

const AUTO_SLIDE_MS = 5000

export function HeroBanner() {
  const [activeIndex, setActiveIndex] = React.useState(0)
  const [hovered, setHovered] = React.useState(false)
  const [focusWithin, setFocusWithin] = React.useState(false)
  const [autoplay, setAutoplay] = React.useState(true)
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
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const timer = window.setInterval(goNext, AUTO_SLIDE_MS)
    return () => window.clearInterval(timer)
  }, [autoplay, paused, prefersReducedMotion, goNext])

  return (
    <section
      className="group relative w-full overflow-hidden bg-paper"
      aria-roledescription="carousel"
      aria-label="Featured collections"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocusWithin(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setFocusWithin(false)
        }
      }}
    >
      {/* Full-width edge-to-edge slider */}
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
            <Link href={item.primary.href} className="block w-full focus-visible:outline-none">
              <Image
                src={item.src}
                alt={item.alt}
                width={1238}
                height={832}
                priority={index === 0}
                loading="eager"
                fetchPriority={index === 0 ? "high" : "auto"}
                quality={90}
                sizes="100vw"
                className="block h-auto max-h-[82vh] w-full object-cover object-center"
              />
            </Link>
          </div>
        ))}
      </div>

      {/* Subtle bottom gradient for controls readability */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/45 via-black/15 to-transparent"
      />

      {/* Minimal Left / Right navigation arrows */}
      <button
        type="button"
        aria-label="Previous slide"
        onClick={() => {
          setAutoplay(false)
          goPrev()
        }}
        className="absolute top-1/2 left-3 z-10 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-md border border-white/25 bg-black/35 text-white backdrop-blur-sm transition-all duration-200 hover:bg-black/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:left-5 sm:size-11 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
      >
        <ChevronLeft className="size-5" aria-hidden="true" />
      </button>

      <button
        type="button"
        aria-label="Next slide"
        onClick={() => {
          setAutoplay(false)
          goNext()
        }}
        className="absolute top-1/2 right-3 z-10 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-md border border-white/25 bg-black/35 text-white backdrop-blur-sm transition-all duration-200 hover:bg-black/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:right-5 sm:size-11 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
      >
        <ChevronRight className="size-5" aria-hidden="true" />
      </button>

      {/* Bottom bar: slide indicators + unobtrusive CTA */}
      <div className="absolute inset-x-0 bottom-3 z-10 mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 sm:bottom-5 sm:px-6 lg:px-8">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-md bg-black/35 px-2.5 py-1.5 backdrop-blur-sm" role="group" aria-label="Choose a slide">
            {SLIDES.map((item, index) => {
              const isActive = index === activeIndex
              return (
                <button
                  key={item.src}
                  type="button"
                  aria-label={`Go to slide ${index + 1}`}
                  aria-current={isActive ? "true" : undefined}
                  onClick={() => {
                    setAutoplay(false)
                    goTo(index)
                  }}
                  className="inline-flex h-5 items-center justify-center px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <span
                    className={cn(
                      "block h-1.5 rounded-full transition-all duration-300 motion-reduce:transition-none",
                      isActive ? "w-6 bg-gold" : "w-2 bg-white/55 hover:bg-white/80",
                    )}
                  />
                </button>
              )
            })}
          </div>

          {!prefersReducedMotion && (
            <button
              type="button"
              onClick={() => setAutoplay((a) => !a)}
              aria-label={autoplay ? "Pause slideshow" : "Play slideshow"}
              className="inline-flex size-8 items-center justify-center rounded-md bg-black/35 text-white/90 backdrop-blur-sm transition-colors hover:bg-black/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              {autoplay ? <Pause className="size-3.5" aria-hidden="true" /> : <Play className="size-3.5" aria-hidden="true" />}
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Link
            href={slide.primary.href}
            className="group/cta inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-4 font-nav text-xs font-medium text-primary-foreground shadow-sm transition-all duration-200 hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:h-10 sm:px-5 sm:text-sm"
          >
            {slide.primary.label}
            <ArrowRight
              className="size-3.5 transition-transform duration-200 group-hover/cta:translate-x-0.5 motion-reduce:transition-none"
              aria-hidden="true"
            />
          </Link>
          <Link
            href={slide.secondary.href}
            className="hidden h-10 items-center rounded-md border border-white/35 bg-black/35 px-4 font-nav text-sm font-medium text-white backdrop-blur-sm transition-colors duration-200 hover:bg-black/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:inline-flex"
          >
            {slide.secondary.label}
          </Link>
        </div>
      </div>

      <p className="sr-only" aria-live={autoplayActive ? "off" : "polite"}>
        Showing slide {activeIndex + 1} of {SLIDES.length}: {slide.title}
      </p>
    </section>
  )
}
