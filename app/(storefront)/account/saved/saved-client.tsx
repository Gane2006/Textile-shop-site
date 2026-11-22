"use client"

import Link from "next/link"
import Image from "next/image"
import { useCart } from "@/context/cart-context"
import { useCurrency } from "@/components/currency-provider"
import { Button } from "@/components/ui/button"
import { Bookmark, Loader2, Undo2 } from "lucide-react"

export function SavedClient() {
  const { savedForLater, restoreSaved, removeSaved, mutating, status } = useCart()
  const { formatUsdCents } = useCurrency()

  if (status === "loading") {
    return <div className="mt-6 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading…</div>
  }

  if (savedForLater.length === 0) {
    return (
      <div className="mt-6 rounded-xl border border-dashed border-border p-10 text-center">
        <Bookmark className="mx-auto size-8 text-muted-foreground" />
        <p className="mt-3 text-sm font-medium text-foreground">Nothing saved for later</p>
        <p className="mt-1 text-xs text-muted-foreground">Save items from your cart and they&apos;ll wait for you here.</p>
        <Button className="mt-4" render={<Link href="/cart" />}>Go to cart</Button>
      </div>
    )
  }

  return (
    <div className="mt-6 flex flex-col divide-y divide-border rounded-xl border border-border bg-card px-4 sm:px-6">
      {savedForLater.map((saved) => (
        <div key={saved.savedId} className="flex items-center gap-4 py-4">
          <Link href={`/products/${saved.slug}`} className="relative block size-20 shrink-0 overflow-hidden rounded-lg bg-muted">
            <Image src={saved.image} alt={saved.name} fill className="object-cover" sizes="80px" />
          </Link>
          <div className="min-w-0 flex-1">
            <Link href={`/products/${saved.slug}`} className="line-clamp-1 text-sm font-medium text-foreground hover:underline">{saved.name}</Link>
            {saved.selectedVariants.length > 0 && <p className="mt-0.5 text-xs text-muted-foreground">{saved.variantLabel}</p>}
            <p className="mt-1 text-sm font-semibold text-foreground">{formatUsdCents(saved.unitPriceCents)}</p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <Button variant="outline" size="sm" onClick={() => restoreSaved(saved.savedId)} disabled={mutating}>
              <Undo2 className="mr-1.5 size-3.5" /> Move to Cart
            </Button>
            <button onClick={() => removeSaved(saved.savedId)} className="text-xs text-muted-foreground transition-colors hover:text-destructive" disabled={mutating}>
              Remove
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}
