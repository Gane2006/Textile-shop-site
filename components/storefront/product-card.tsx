"use client"

import Link from "next/link"
import Image from "next/image"
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type RefObject,
} from "react"
import type { Product } from "@/types"
import { Card, CardContent } from "@/components/ui/card"
import { Heart, Star, StarHalf, Eye, GitCompareArrows } from "lucide-react"
import { cn } from "@/lib/utils"
import { toast } from "sonner"
import { useCart } from "@/context/cart-context"
import { useWishlist } from "@/context/wishlist-context"
import { useCurrency } from "@/components/currency-provider"
import { QuickViewDialog } from "@/components/storefront/quick-view-dialog"

interface ProductCardProps {
  product: Product
  view?: "grid" | "list"
  /** Responsive image sizes string; rails override the grid default. */
  imageSizes?: string
  showCompare?: boolean
  isCompareSelected?: boolean
  onCompareToggle?: (productId: string) => void
  onQuickAdd?: (product: Product) => void
  onWishlistToggle?: (product: Product) => void
}

function StockStatus({ stock }: { stock: number }) {
  if (stock === 0) return <span className="text-xs font-medium text-destructive">Out of Stock</span>
  if (stock <= 15) return <span className="text-xs font-medium text-muted-foreground">Only {stock} left</span>
  return null
}

export function formatReviewCount(count: number): string {
  if (count >= 1000) {
    const k = count / 1000
    return k % 1 === 0 ? `${k}k` : `${k.toFixed(1)}k`
  }
  return count.toString()
}

function StarRating({ rating, count }: { rating: number; count: number }) {
  const fullStars = Math.floor(rating)
  const hasHalf = rating - fullStars >= 0.25 && rating - fullStars < 0.75
  const emptyStars = 5 - fullStars - (hasHalf ? 1 : 0)

  return (
    <div className="flex items-center gap-1">
      <div className="flex items-center" aria-label={`${rating} out of 5 stars`}>
        {Array.from({ length: fullStars }, (_, i) => (
          <Star key={`full-${i}`} className="size-3 fill-warning text-warning" />
        ))}
        {hasHalf && <StarHalf key="half" className="size-3 fill-warning text-warning" />}
        {Array.from({ length: emptyStars }, (_, i) => (
          <Star key={`empty-${i}`} className="size-3 fill-muted text-muted" />
        ))}
      </div>
      <span className="text-xs text-muted-foreground">({formatReviewCount(count)})</span>
    </div>
  )
}

function isNewArrival(createdAt: string): boolean {
  const created = new Date(createdAt)
  const now = new Date()
  const diffDays = (now.getTime() - created.getTime()) / (1000 * 60 * 60 * 24)
  return diffDays <= 30
}

function getPriceRange(product: Product): { min: number; max: number } | null {
  if (!product.variants?.length) return null
  const adjustments = product.variants.map((v) => v.priceAdjustment)
  const minAdj = Math.min(...adjustments)
  const maxAdj = Math.max(...adjustments)
  if (minAdj === maxAdj) return null
  const base = product.salePrice ?? product.price
  return { min: base + minAdj, max: base + maxAdj }
}

function PriceDisplay({ product }: { product: Product }) {
  const { formatUsdCents } = useCurrency()
  const range = getPriceRange(product)
  const pct = product.salePrice ? Math.round(((product.price - product.salePrice) / product.price) * 100) : 0
  const toCents = (d: number) => Math.round(d * 100)

  if (range) {
    return (
      <div className="flex flex-wrap items-baseline gap-1.5">
        <span className="text-sm font-semibold text-foreground tabular-nums">
          {formatUsdCents(toCents(range.min))}–{formatUsdCents(toCents(range.max))}
        </span>
        {product.salePrice && (
          <span className="text-xs text-muted-foreground line-through tabular-nums">{formatUsdCents(toCents(product.price))}</span>
        )}
      </div>
    )
  }
  if (product.salePrice) {
    return (
      <div className="flex flex-wrap items-baseline gap-1.5">
        <span className="text-sm font-semibold text-foreground tabular-nums">{formatUsdCents(toCents(product.salePrice))}</span>
        <span className="text-xs text-muted-foreground line-through tabular-nums">{formatUsdCents(toCents(product.price))}</span>
        <span className="text-xs font-semibold text-madder tabular-nums">{pct}% off</span>
      </div>
    )
  }
  return <span className="text-sm font-semibold text-foreground tabular-nums">{formatUsdCents(toCents(product.price))}</span>
}

/* ------------------------------------------------------------------ */
/* P1-3: Colour variant swatches                                       */
/* ------------------------------------------------------------------ */
function ColorSwatches({
  product,
  selectedIdx,
  onSelect,
}: {
  product: Product
  selectedIdx: number
  onSelect: (idx: number) => void
}) {
  const colorVariants = product.variants.filter((v) => v.type === "color")
  if (colorVariants.length <= 1) return null

  return (
    <div
      className="flex gap-1.5 p-0.5"
      role="listbox"
      aria-label="Colour options"
    >
      {colorVariants.map((v, idx) => (
        <button
          key={v.id}
          role="option"
          aria-selected={idx === selectedIdx}
          aria-label={v.name}
          className="flex size-6 shrink-0 items-center justify-center rounded-full transition-[transform] active:scale-95 pointer-coarse:size-11"
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); onSelect(idx) }}
          onMouseEnter={() => onSelect(idx)}
        >
          <span
            aria-hidden="true"
            className={cn(
              "size-4 rounded-full ring-1 ring-border transition-shadow",
              idx === selectedIdx && "ring-2 ring-foreground ring-offset-2 ring-offset-background",
            )}
            style={{ backgroundColor: v.value }}
          />
        </button>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* P1-4: Size availability on card hover                               */
/* ------------------------------------------------------------------ */
function DescriptorWithSizes({
  product,
}: {
  product: Product
}) {
  const sizeVariants = product.variants.filter((v) => v.type === "size")
  const hasSizes = sizeVariants.length > 0

  if (!hasSizes) {
    // No size dimension — always show product name
    return (
      <h3 className="line-clamp-1 text-sm font-semibold text-foreground">
        {product.name}
      </h3>
    )
  }

  const inStockSizes = sizeVariants.filter((v) => v.stock > 0)
  const allOutOfStock = inStockSizes.length === 0
  const sizeLine = allOutOfStock
    ? "Out of stock"
    : `Sizes: ${inStockSizes.map((v) => v.name).join(", ")}`

  return (
    <div className="relative h-[1.25rem] overflow-hidden">
      {/* Default: product name */}
      <h3 className="absolute inset-0 line-clamp-1 text-sm font-semibold text-foreground transition-opacity duration-200 lg:group-hover:opacity-0">
        {product.name}
      </h3>
      {/* Hover: sizes (lg+ only) */}
      <p
        className={cn(
          "absolute inset-0 line-clamp-1 text-[13px] transition-opacity duration-200 opacity-0 lg:group-hover:opacity-100",
          allOutOfStock ? "text-destructive" : "text-muted-foreground"
        )}
      >
        {sizeLine}
      </p>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Pointer tilt — mouse only, disabled on touch and reduced motion.    */
/* Writes CSS variables so the transform never touches layout.         */
/* ------------------------------------------------------------------ */
function useCardTilt(cardRef: RefObject<HTMLDivElement | null>) {
  const frameRef = useRef<number | null>(null)
  const enabledRef = useRef(false)
  const [enabled, setEnabled] = useState(false)

  const clearTilt = useCallback(() => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current)
      frameRef.current = null
    }
    const element = cardRef.current
    if (!element) return
    element.style.removeProperty("--tilt-x")
    element.style.removeProperty("--tilt-y")
    element.removeAttribute("data-tilted")
  }, [cardRef])

  useEffect(() => {
    const hoverMedia = window.matchMedia("(hover: hover) and (pointer: fine)")
    const motionMedia = window.matchMedia("(prefers-reduced-motion: reduce)")

    const sync = () => {
      const next = hoverMedia.matches && !motionMedia.matches
      enabledRef.current = next
      setEnabled(next)
      if (!next) clearTilt()
    }

    sync()
    hoverMedia.addEventListener("change", sync)
    motionMedia.addEventListener("change", sync)

    return () => {
      hoverMedia.removeEventListener("change", sync)
      motionMedia.removeEventListener("change", sync)
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
    }
  }, [clearTilt])

  const onPointerMove = useCallback((event: PointerEvent<HTMLElement>) => {
    if (!enabledRef.current || event.pointerType !== "mouse" || event.buttons !== 0) return
    const element = cardRef.current
    if (!element) return

    const rect = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - rect.left) / rect.width - 0.5
    const y = (event.clientY - rect.top) / rect.height - 0.5

    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current)
    frameRef.current = requestAnimationFrame(() => {
      // Stay subtle: at most ~3.5deg of tilt in either direction.
      element.style.setProperty("--tilt-x", `${(-y * 7).toFixed(2)}deg`)
      element.style.setProperty("--tilt-y", `${(x * 7).toFixed(2)}deg`)
      element.setAttribute("data-tilted", "true")
      frameRef.current = null
    })
  }, [cardRef])

  const onPointerLeave = useCallback(() => {
    clearTilt()
  }, [clearTilt])

  return { enabled, onPointerMove, onPointerLeave }
}

export function ProductCard({
  product,
  view = "grid",
  imageSizes = "(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw",
  showCompare = false,
  isCompareSelected = false,
  onCompareToggle,
  onQuickAdd,
  onWishlistToggle,
}: ProductCardProps) {
  const { addItem } = useCart()
  const { isInWishlist, toggle: toggleWishlist } = useWishlist()
  const wishActive = isInWishlist(product.id)
  const [quickViewOpen, setQuickViewOpen] = useState(false)
  const [selectedColorIdx, setSelectedColorIdx] = useState(0)
  const tiltCardRef = useRef<HTMLDivElement>(null)
  const tilt = useCardTilt(tiltCardRef)

  // P1-3: derive colour-specific link query param
  const colorVariants = product.variants.filter((v) => v.type === "color")
  const selectedColorName = colorVariants.length > 1 ? colorVariants[selectedColorIdx]?.name : undefined
  const productHref = selectedColorName
    ? `/products/${product.slug}?colour=${encodeURIComponent(selectedColorName)}`
    : `/products/${product.slug}`

  if (view === "list") {
    return (
      <Card className="group rounded-none border border-rule bg-card ring-0 transition-colors hover:border-foreground/30">
        <CardContent className="flex gap-4 p-4">
          {/* P2-8: list view — aspect-[3/4] with w-24/w-32 instead of square */}
          <Link
            href={productHref}
            className="relative block w-24 shrink-0 overflow-hidden border border-rule bg-muted sm:w-32 aspect-[3/4]"
          >
            <Image
              src={product.image}
              alt={product.name}
              fill
              sizes="(max-width: 640px) 50vw, 25vw"
              className="object-cover"
            />
            {product.salePrice && (
              <span className="absolute left-1.5 top-1.5 bg-madder px-1.5 py-0.5 text-[10px] font-semibold text-white dark:text-pattern">Sale</span>
            )}
          </Link>
          <div className="flex flex-1 flex-col gap-1">
            <div className="flex items-start justify-between gap-2">
              <Link href={productHref}>
                <h3 className="text-sm font-semibold text-foreground transition-colors hover:text-primary">
                  {product.name}
                </h3>
                <p className="text-[13px] text-muted-foreground">{product.brand}</p>
              </Link>
              <button
                className="shrink-0 p-1"
                aria-label="Add to wishlist"
                onClick={() => { toggleWishlist(product); onWishlistToggle?.(product); toast.success(wishActive ? `${product.name} removed from wishlist` : `${product.name} added to wishlist`) }}
              >
                <Heart className={cn("size-4 text-muted-foreground hover:text-foreground transition-colors", wishActive && "fill-primary text-primary")} />
              </button>
            </div>
            <StarRating rating={product.rating} count={product.reviewCount} />
            <div className="mt-auto flex items-center gap-2">
              <PriceDisplay product={product} />
              <span className="ml-auto"><StockStatus stock={product.stock} /></span>
            </div>
          </div>
        </CardContent>
      </Card>
    )
  }

  const secondImage = product.images?.[1]
  const hasSale = !!product.salePrice
  const isNew = product.stock > 0 && isNewArrival(product.createdAt) && !hasSale

  return (
    <div
      data-product-card
      data-tilt-enabled={tilt.enabled ? "true" : "false"}
      className="group h-full"
      onPointerMove={tilt.onPointerMove}
      onPointerLeave={tilt.onPointerLeave}
    >
      <div ref={tiltCardRef} data-tilt-card className="product-tilt flex h-full flex-col">
        {/* Image */}
        <Link href={productHref} className="relative block aspect-[3/4] overflow-hidden border border-rule bg-muted transition-[border-color,box-shadow] duration-300 group-hover:border-foreground/30 group-hover:shadow-[0_24px_46px_-28px_rgba(36,36,36,0.6)] motion-reduce:transition-none dark:group-hover:shadow-[0_24px_46px_-24px_rgba(0,0,0,0.8)]">
          <Image
            src={product.image}
            alt={product.name}
            fill
            sizes={imageSizes}
            className={cn(
              "object-cover transition-[opacity,transform] duration-500 ease-out group-hover:scale-[1.045] motion-reduce:group-hover:scale-100",
              secondImage && "group-hover:opacity-0"
            )}
          />
          {secondImage && (
            <Image
              src={secondImage}
              alt={`${product.name} alternate view`}
              fill
              sizes={imageSizes}
              className="object-cover opacity-0 transition-[opacity,transform] duration-500 ease-out group-hover:scale-[1.045] group-hover:opacity-100 motion-reduce:group-hover:scale-100"
            />
          )}

          {/* Single badge */}
          {hasSale && (
            <span className="absolute left-2 top-2 z-10 bg-madder px-1.5 py-0.5 text-[10px] font-semibold text-white dark:text-pattern">
              Sale
            </span>
          )}
          {!hasSale && product.stock === 0 && (
            <span className="absolute left-2 top-2 z-10 bg-ink px-1.5 py-0.5 text-[10px] font-semibold text-chalk">
              Sold out
            </span>
          )}
          {isNew && (
            <span className="absolute left-2 top-2 z-10 bg-ink px-1.5 py-0.5 text-[10px] font-semibold text-chalk">
              New
            </span>
          )}

          {/* Rating chip — bottom-left of image */}
          <span className="absolute bottom-2 left-2 z-10 flex items-center gap-1.5 border border-rule bg-chalk px-2 py-0.5 text-xs font-medium text-ink pointer-coarse:bottom-[4.25rem]">
            {product.rating}
            <Star className="size-2.5 fill-marigold text-marigold" aria-hidden="true" />
            <span className="text-muted-foreground">({formatReviewCount(product.reviewCount)})</span>
          </span>

          {/* Wishlist */}
          <button
            data-card-action
            className={cn(
              "absolute right-2 top-2 z-10 flex size-8 items-center justify-center border border-rule bg-chalk/95 transition-[transform,opacity] duration-200 hover:scale-110 active:scale-95 motion-reduce:transition-none motion-reduce:hover:scale-100 pointer-coarse:size-11",
              wishActive ? "opacity-100" : "opacity-100 lg:opacity-0 lg:group-hover:opacity-100 focus-visible:opacity-100"
            )}
            aria-label={wishActive ? "Remove from wishlist" : "Add to wishlist"}
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleWishlist(product); onWishlistToggle?.(product); toast.success(wishActive ? `${product.name} removed from wishlist` : `${product.name} added to wishlist`) }}
          >
            <Heart className={cn("size-4", wishActive ? "fill-destructive text-destructive" : "text-foreground/60")} />
          </button>

          {/* Quick View */}
          <button
            data-card-action
            className="absolute right-2 top-12 z-10 flex size-8 items-center justify-center border border-rule bg-chalk/95 opacity-0 transition-[transform,opacity] duration-200 hover:scale-110 active:scale-95 group-hover:opacity-100 motion-reduce:transition-none motion-reduce:hover:scale-100 pointer-coarse:top-14 pointer-coarse:size-11 focus-visible:opacity-100"
            aria-label={`Quick view ${product.name}`}
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setQuickViewOpen(true) }}
          >
            <Eye className="size-4 text-foreground/60" />
          </button>

          {/* Compare icon — hover only, below quick view */}
          {showCompare && (
            <button
              data-card-action
              className={cn(
                "absolute right-2 top-[5.5rem] z-10 flex size-8 items-center justify-center border border-rule bg-chalk/95 transition-[transform,opacity] duration-200 hover:scale-110 active:scale-95 motion-reduce:transition-none motion-reduce:hover:scale-100 pointer-coarse:top-[6.75rem] pointer-coarse:size-11",
                isCompareSelected ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
              )}
              aria-label={isCompareSelected ? `Remove ${product.name} from compare` : `Compare ${product.name}`}
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); onCompareToggle?.(product.id) }}
            >
              <GitCompareArrows className={cn("size-4", isCompareSelected ? "text-primary" : "text-foreground/60")} />
            </button>
          )}

          {/* Add to bag */}
          {product.stock > 0 && (
            <div className="absolute inset-x-0 bottom-0 z-10 translate-y-full p-2 opacity-0 transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100 pointer-coarse:translate-y-0 pointer-coarse:opacity-100">
              <button
                className="flex min-h-11 w-full items-center justify-center gap-2 bg-ink py-2.5 text-xs font-semibold text-chalk transition-opacity hover:opacity-90"
                aria-label={`Add ${product.name} to bag`}
                onClick={(e) => {
                  e.preventDefault(); e.stopPropagation()
                  // Apparel needs a size decision — send shoppers to the PDP instead of guessing
                  const hasSizes = product.variants.some((v) => v.type === "size")
                  if (hasSizes) { window.location.href = productHref; return }
                  addItem({ productId: product.id }); onQuickAdd?.(product); toast.success(`${product.name} added to cart`)
                }}
              >
                Add to bag
              </button>
            </div>
          )}
        </Link>

        {/* Info — name/sizes swap first, brand below, price, colour swatches */}
        <div className="flex flex-col gap-1 pt-2.5">
          <Link href={productHref} className="block pointer-coarse:min-h-11">
            {/* P1-4: size availability on hover (lg+) */}
            <DescriptorWithSizes product={product} />
            <p className="text-[13px] text-muted-foreground">{product.brand}</p>
          </Link>
          <PriceDisplay product={product} />
          {/* P1-3: colour swatches below price */}
          <ColorSwatches
            product={product}
            selectedIdx={selectedColorIdx}
            onSelect={setSelectedColorIdx}
          />
        </div>
      </div>
      <QuickViewDialog product={product} open={quickViewOpen} onOpenChange={setQuickViewOpen} />
    </div>
  )
}
