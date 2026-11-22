"use client"

import Link from "next/link"
import { useRecentlyViewed } from "@/context/recently-viewed-context"
import { ProductCard } from "@/components/storefront/product-card"
import { Button } from "@/components/ui/button"
import { History, Trash2 } from "lucide-react"

export function RecentlyViewedClient() {
  const { items, clear } = useRecentlyViewed()

  if (items.length === 0) {
    return (
      <div className="mt-6 rounded-xl border border-dashed border-border p-10 text-center">
        <History className="mx-auto size-8 text-muted-foreground" />
        <p className="mt-3 text-sm font-medium text-foreground">No recently viewed products</p>
        <p className="mt-1 text-xs text-muted-foreground">Products you open will appear here, on this device only.</p>
        <Button className="mt-4" render={<Link href="/products" />}>Browse products</Button>
      </div>
    )
  }

  return (
    <div className="mt-6">
      <div className="mb-3 flex justify-end">
        <Button variant="ghost" size="sm" onClick={clear} className="text-muted-foreground">
          <Trash2 className="mr-1.5 size-4" /> Clear history
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {items.map((product) => <ProductCard key={product.id} product={product} />)}
      </div>
    </div>
  )
}
