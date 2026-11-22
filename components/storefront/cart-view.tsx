"use client"

import Link from "next/link"
import Image from "next/image"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { CartLineItem } from "@/components/storefront/cart-line-item"
import { OrderSummary } from "@/components/storefront/order-summary"
import { ProductCard } from "@/components/storefront/product-card"
import { ShoppingCart, ShoppingBag, Check, AlertCircle, X, Truck, Loader2, RotateCcw, Bookmark, Undo2 } from "lucide-react"
import { useCart } from "@/context/cart-context"
import { useCurrency } from "@/components/currency-provider"
import type { CatalogProduct } from "@/lib/repositories/catalog"

const FREE_SHIPPING_THRESHOLD_CENTS = 10_000

export function CartView({ recommendations }: { recommendations: CatalogProduct[] }) {
  const {
    items,
    savedForLater,
    snapshot,
    status,
    mutating,
    removeItem,
    updateQuantity,
    applyDiscount,
    removeDiscount,
    saveForLater,
    restoreSaved,
    removeSaved,
  } = useCart()
  const { formatUsdCents } = useCurrency()

  const [promoCode, setPromoCode] = useState("")

  const subtotalCents = snapshot?.subtotalCents ?? 0
  const totalDiscountCents = snapshot?.totalDiscountCents ?? 0
  const discountedSubtotal = snapshot?.discountedSubtotalCents ?? subtotalCents
  const freeShippingProgress = Math.min(100, (discountedSubtotal / FREE_SHIPPING_THRESHOLD_CENTS) * 100)
  const amountToFreeShipping = Math.max(0, FREE_SHIPPING_THRESHOLD_CENTS - discountedSubtotal)
  const freeShippingApplied = snapshot?.freeShippingApplied ?? false
  const applications = snapshot?.applications ?? []
  const rejected = snapshot?.rejectedDiscounts ?? []

  async function handleApplyPromo(e: React.FormEvent) {
    e.preventDefault()
    const code = promoCode.trim().toUpperCase()
    if (!code) return
    await applyDiscount(code)
    setPromoCode("")
  }

  if (status === "loading") {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex items-center justify-center gap-3 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" /> Loading your cart…
        </div>
      </div>
    )
  }

  if (items.length === 0 && savedForLater.length === 0) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 animate-fade-in">
        <div className="flex flex-col items-center gap-4 py-16 text-center">
          <div className="flex size-20 items-center justify-center rounded-full bg-muted">
            <ShoppingBag className="size-10 text-muted-foreground" />
          </div>
          <h1 className="text-2xl font-bold text-foreground">Your cart is empty</h1>
          <p className="text-muted-foreground">Looks like you haven&apos;t added anything yet. Discover something you love.</p>
          <Button render={<Link href="/products" />} className="mt-2 rounded-full px-8" size="lg">
            Browse Products
          </Button>
        </div>
        <div className="mt-4">
          <h2 className="mb-4 text-lg font-semibold text-foreground">Trending now</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {recommendations.slice(0, 4).map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 animate-fade-in">
      <h1 className="mb-6 text-2xl font-bold text-foreground md:text-3xl">
        Your Cart{" "}
        {items.length > 0 && (
          <span className="font-normal text-muted-foreground">
            ({items.reduce((n, i) => n + i.quantity, 0)} {items.reduce((n, i) => n + i.quantity, 0) === 1 ? "item" : "items"})
          </span>
        )}
      </h1>

      <div className="flex flex-col gap-8 lg:flex-row">
        <div className="flex-1 lg:max-w-[65%]">
          {/* Free shipping progress */}
          {items.length > 0 && (
            <div className="mb-4 rounded-xl border border-border bg-card p-4">
              <div className="flex items-center gap-2 text-sm">
                <Truck className="size-4 text-primary" />
                {freeShippingApplied || amountToFreeShipping === 0 ? (
                  <span className="font-medium text-foreground">Your order ships <strong>free</strong></span>
                ) : (
                  <span className="text-muted-foreground">
                    You&apos;re <strong className="text-foreground">{formatUsdCents(amountToFreeShipping)}</strong> away from free shipping
                  </span>
                )}
              </div>
              <Progress value={freeShippingApplied ? 100 : freeShippingProgress} className="mt-2 h-1.5" />
            </div>
          )}

          {/* Line items */}
          <div className="divide-y divide-border rounded-xl border border-border bg-card px-4 sm:px-6">
            {items.map((item) => (
              <CartLineItem
                key={item.lineId}
                item={item}
                onQuantityChange={updateQuantity}
                onRemove={removeItem}
                onSaveForLater={saveForLater}
              />
            ))}
            {items.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">Nothing left in your cart — items saved for later are below.</p>
            )}
          </div>

          {/* Saved for later */}
          {savedForLater.length > 0 && (
            <div className="mt-6 rounded-xl border border-border bg-card p-4 sm:p-6">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
                <Bookmark className="size-4" /> Saved for Later ({savedForLater.length})
              </h2>
              <div className="flex flex-col divide-y divide-border">
                {savedForLater.map((saved) => (
                  <div key={saved.savedId} className="flex items-center gap-4 py-3">
                    <Link href={`/products/${saved.slug}`} className="relative block size-16 shrink-0 overflow-hidden rounded-lg bg-muted">
                      <Image src={saved.image} alt={saved.name} fill className="object-cover" sizes="64px" />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <Link href={`/products/${saved.slug}`} className="line-clamp-1 text-sm font-medium text-foreground hover:underline">
                        {saved.name}
                      </Link>
                      {saved.selectedVariants.length > 0 && (
                        <p className="text-xs text-muted-foreground">{saved.variantLabel}</p>
                      )}
                      <p className="text-sm font-semibold text-foreground">{formatUsdCents(saved.unitPriceCents)}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <Button variant="outline" size="sm" onClick={() => restoreSaved(saved.savedId)} disabled={mutating}>
                        <Undo2 className="mr-1.5 size-3.5" /> Move to Cart
                      </Button>
                      <button onClick={() => removeSaved(saved.savedId)} className="text-xs text-muted-foreground hover:text-destructive transition-colors">
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Order summary sidebar */}
        <aside className="lg:w-[35%]">
          <div className="flex flex-col gap-4 lg:sticky lg:top-20">
            {/* Discount codes */}
            <form onSubmit={handleApplyPromo} className="rounded-xl border border-border bg-card p-4">
              <label htmlFor="promo" className="text-sm font-medium text-foreground">Promo code</label>
              <div className="mt-2 flex gap-2">
                <Input
                  id="promo"
                  placeholder="WELCOME10"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value)}
                  className="h-9 uppercase"
                  autoComplete="off"
                  disabled={mutating}
                />
                <Button type="submit" variant="outline" size="sm" className="h-9 shrink-0" disabled={mutating || !promoCode.trim()}>
                  {mutating ? <Loader2 className="size-4 animate-spin" /> : "Apply"}
                </Button>
              </div>

              {/* Applied codes */}
              {applications.map((app) => (
                <div key={app.code} className="mt-2 flex items-center justify-between rounded-lg bg-chart-3/10 px-3 py-2 text-sm">
                  <span className="flex items-center gap-2 font-medium text-chart-3">
                    <Check className="size-4" /> {app.code}
                    <span className="text-xs font-normal text-muted-foreground">
                      {app.type === "free_shipping" ? "free shipping" : `−${formatUsdCents(app.discountCents)}`}
                    </span>
                  </span>
                  <button onClick={() => removeDiscount(app.code)} className="rounded p-0.5 text-muted-foreground hover:text-destructive" aria-label={`Remove ${app.code}`}>
                    <X className="size-4" />
                  </button>
                </div>
              ))}

              {/* Rejected codes — with the server's reason */}
              {rejected.map((r) => (
                <p key={r.code} className="mt-2 flex items-start gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive" role="alert">
                  <AlertCircle className="mt-0.5 size-3.5 shrink-0" /> <span><strong>{r.code}</strong>: {r.reason}</span>
                </p>
              ))}
            </form>

            <OrderSummary
              subtotalCents={subtotalCents}
              shippingCents={snapshot?.estimatedShippingCents ?? 0}
              taxCents={snapshot?.estimatedTaxCents ?? 0}
              totalCents={snapshot?.estimatedTotalCents ?? 0}
              discountCents={totalDiscountCents}
              taxLabel={`Est. tax (${((snapshot?.estimatedTaxRate ?? 0) * 100).toFixed(2)}%)`}
            />

            <Button render={<Link href="/checkout" />} size="lg" className="h-12 rounded-full text-base" disabled={items.length === 0}>
              <ShoppingCart className="mr-2 size-5" />
              Proceed to Checkout
            </Button>
            <Link href="/products" className="text-center text-sm text-muted-foreground hover:text-foreground transition-colors">
              Continue shopping
            </Link>
            <p className="text-center text-xs text-muted-foreground">
              Taxes and shipping confirmed at checkout ·{" "}
              <Link href="/returns" className="underline underline-offset-2 hover:text-foreground">
                <RotateCcw className="mr-0.5 inline size-3" />30-day returns
              </Link>
            </p>
          </div>
        </aside>
      </div>

      {/* Recommendations */}
      <div className="mt-12">
        <h2 className="mb-4 text-lg font-semibold text-foreground">Frequently bought together</h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {recommendations.slice(0, 4).map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </div>
    </div>
  )
}
