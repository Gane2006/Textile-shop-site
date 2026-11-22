"use client"

import Link from "next/link"
import { useWishlist } from "@/context/wishlist-context"
import { useCurrency } from "@/components/currency-provider"
import { ProductCard } from "@/components/storefront/product-card"
import { Button } from "@/components/ui/button"
import { Heart, Loader2, TrendingDown } from "lucide-react"

export function WishlistClient() {
  const { items, loading, remove } = useWishlist()
  const { formatUsdCents } = useCurrency()

  if (loading) {
    return <div className="mt-6 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading wishlist…</div>
  }

  if (items.length === 0) {
    return (
      <div className="mt-6 rounded-xl border border-dashed border-border p-10 text-center">
        <Heart className="mx-auto size-8 text-muted-foreground" />
        <p className="mt-3 text-sm font-medium text-foreground">Nothing saved yet</p>
        <p className="mt-1 text-xs text-muted-foreground">Tap the heart on any product to keep it here.</p>
        <Button className="mt-4" render={<Link href="/products" />}>Browse products</Button>
      </div>
    )
  }

  return (
    <div className="mt-6">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {items.map((item) => {
          const priceCents = item.product.salePriceCents ?? item.product.priceCents
          const dropped = item.previousPriceCents !== null && priceCents < item.previousPriceCents
          return (
            <div key={item.product.id} className="flex flex-col gap-1.5">
              {dropped && (
                <span className="inline-flex w-fit items-center gap-1 rounded-full bg-chart-2/15 px-2 py-0.5 text-[10px] font-semibold text-chart-2">
                  <TrendingDown className="size-3" /> Price dropped {item.previousPriceCents ? `${formatUsdCents(item.previousPriceCents - priceCents)}` : ""}
                </span>
              )}
              <ProductCard product={item.product} />
              <button onClick={() => remove(item.product.id)} className="text-xs text-muted-foreground transition-colors hover:text-destructive">
                Remove from wishlist
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
