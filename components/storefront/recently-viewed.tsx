"use client"

import Link from "next/link"
import { ArrowRight, Clock } from "lucide-react"

import { useRecentlyViewed } from "@/context/recently-viewed-context"
import { ProductCard } from "@/components/storefront/product-card"

export function RecentlyViewed() {
  const { items } = useRecentlyViewed()

  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3 border-t-2 border-primary pt-4">
        <div>
          <h2 className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Recently viewed
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Pick up right where you left off.
          </p>
        </div>
        {items.length > 0 && (
          <Link
            href="/account/recently-viewed"
            className="group inline-flex items-center gap-1.5 font-nav text-sm font-medium text-foreground underline decoration-rule decoration-2 underline-offset-4 transition-colors hover:decoration-foreground"
          >
            View history
            <ArrowRight
              className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none"
              aria-hidden="true"
            />
          </Link>
        )}
      </div>

      {items.length === 0 ? (
        <div className="flex flex-col items-start justify-between gap-4 rounded-lg border border-rule bg-card px-6 py-6 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
              <Clock className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-heading text-base font-medium text-foreground">
                No recently viewed items yet
              </p>
              <p className="text-xs text-muted-foreground">
                Browse our collections and any styles you view will appear here automatically.
              </p>
            </div>
          </div>
          <Link
            href="/products"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-rule bg-background px-4 font-nav text-xs font-medium text-foreground transition-colors hover:bg-muted"
          >
            Browse collection
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-thin">
          {items.map((product) => (
            <div key={product.id} className="w-48 shrink-0 sm:w-56">
              <ProductCard product={product} />
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
