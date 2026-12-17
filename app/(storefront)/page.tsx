import Link from "next/link"
import Image from "next/image"
import { ArrowRight } from "lucide-react"

import { Button } from "@/components/ui/button"
import { HeroBanner } from "@/components/storefront/hero-banner"
import { FitPromiseStrip } from "@/components/storefront/fit-promise-strip"
import { CategorySpotlight } from "@/components/storefront/category-spotlight"
import { ProductRail } from "@/components/storefront/product-rail"
import { Reveal } from "@/components/storefront/reveal"
import { RecentlyViewed } from "@/components/storefront/recently-viewed"
import { listActiveProducts, listCategories } from "@/lib/repositories/catalog"

function SectionHeader({
  title,
  description,
  action,
  note,
}: {
  title: string
  description?: string
  action?: { label: string; href: string }
  note?: string
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3 border-t-2 border-primary pt-4">
      <div>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {title}
          </h2>
          {note && (
            <span className="font-mono text-[11px] tabular-nums text-muted-foreground">{note}</span>
          )}
        </div>
        {description && (
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {action && (
        <Link
          href={action.href}
          className="group inline-flex items-center gap-1.5 font-nav text-sm font-medium text-foreground underline decoration-rule decoration-2 underline-offset-4 transition-colors hover:decoration-foreground min-h-6 pointer-coarse:min-h-11"
        >
          {action.label}
          <ArrowRight
            className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none"
            aria-hidden="true"
          />
        </Link>
      )}
    </div>
  )
}

// Read the live catalogue on every request so products added, edited or
// unpublished from Telegram/admin appear immediately instead of waiting for ISR.
export const dynamic = "force-dynamic"

export default async function HomePage() {
  const [activeProducts, categories] = await Promise.all([
    listActiveProducts(),
    listCategories(),
  ])
  const dealProducts = activeProducts.filter((p) => p.salePrice).slice(0, 4)
  const bestSellers = [...activeProducts]
    .sort((a, b) => b.reviewCount - a.reviewCount)
    .slice(0, 8)
  const saleProduct = dealProducts[0] ?? activeProducts[0]

  return (
    <div className="flex flex-col">
      {/* 1. Full-width Hero Banner */}
      <HeroBanner />

      {/* 2. Shop by Category */}
      <Reveal>
        <section className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          <SectionHeader
            title="Shop by category"
            description="Curated collections for every occasion, crafted for comfort and lasting wear."
            action={{ label: "View all", href: "/products" }}
            note={categories.length ? `${categories.length} departments` : undefined}
          />
          <CategorySpotlight categories={categories} />
        </section>
      </Reveal>

      {/* 3. Best Sellers */}
      {bestSellers.length > 0 && (
        <Reveal>
          <section className="mx-auto w-full max-w-7xl px-4 pb-10 sm:px-6 sm:pb-14 lg:px-8">
            <SectionHeader
              title="Best sellers"
              description="Customer favourites measured for fit, fabric quality, and everyday versatility."
              action={{ label: "View all", href: "/products?sort=popular" }}
              note={`${bestSellers.length} most-loved`}
            />
            <ProductRail products={bestSellers} ariaLabel="Best sellers" autoScroll />
          </section>
        </Reveal>
      )}

      {/* 4. Recently Viewed */}
      <RecentlyViewed />

      {/* 5. Special Offers / Promotional Banner */}
      <Reveal>
        <section className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
          <div className="storefront-card grid overflow-hidden rounded-lg border border-rule bg-card md:grid-cols-2">
            <div className="flex flex-col justify-center gap-4 bg-pattern p-8 text-pattern-foreground sm:p-12">
              <span className="font-nav text-[11px] font-medium uppercase tracking-[0.22em] text-gold">
                Seasonal Edit · Limited Time
              </span>
              <h2 className="max-w-md font-heading text-3xl font-semibold leading-[1.08] tracking-tight sm:text-4xl">
                Up to 40% off selected styles
              </h2>
              <p className="max-w-sm text-sm leading-relaxed text-pattern-foreground/75">
                Mid-season markdowns on everyday pieces and festive favourites. While stocks last.
              </p>
              <Button
                size="lg"
                className="group w-fit gap-2 rounded-md bg-chalk text-ink hover:bg-paper"
                render={<Link href="/products?sale=true" />}
              >
                Shop the sale
                <ArrowRight
                  className="size-4 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none"
                  aria-hidden="true"
                />
              </Button>
            </div>

            {saleProduct?.image ? (
              <div className="relative min-h-[260px] bg-chalk md:min-h-full">
                <Image
                  src={saleProduct.image}
                  alt={saleProduct.name ? `${saleProduct.name} on sale` : "Selected style on sale"}
                  fill
                  loading="lazy"
                  sizes="(max-width: 768px) 100vw, 50vw"
                  className="object-contain p-6 sm:p-10"
                />
              </div>
            ) : (
              <div className="relative hidden bg-chalk md:block" aria-hidden="true">
                <div className="absolute inset-6 rounded-md border border-dashed border-rule" />
              </div>
            )}
          </div>
        </section>
      </Reveal>

      {/* 6. Brand Introduction */}
      <Reveal>
        <section className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          <div className="rounded-lg border border-rule bg-card p-6 sm:p-10">
            <div className="grid items-center gap-8 lg:grid-cols-[1.2fr_1fr]">
              <div className="space-y-3">
                <p className="font-nav text-[11px] font-medium uppercase tracking-[0.22em] text-primary">
                  Sri Lakshmi Textiles · Jayankondam
                </p>
                <h2 className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                  Quality &amp; style in every thread.
                </h2>
                <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                  From breathable everyday cottons to handpicked festive weaves, every garment is measured for honest sizing and backed by our Fit Passport and 30-day return promise.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 lg:justify-end">
                <Link
                  href="/about"
                  className="inline-flex h-10 items-center gap-1.5 rounded-md border border-rule bg-background px-5 font-nav text-sm font-medium text-foreground transition-colors hover:bg-muted"
                >
                  Our story
                </Link>
                <Link
                  href="/fit-passport"
                  className="inline-flex h-10 items-center gap-1.5 rounded-md bg-primary px-5 font-nav text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                >
                  Explore Fit Passport
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </Reveal>

      <FitPromiseStrip />
    </div>
  )
}
