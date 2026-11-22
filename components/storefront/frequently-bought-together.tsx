"use client"

import { useState } from "react"
import Image from "next/image"
import { Plus, Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { useCart } from "@/context/cart-context"
import { toast } from "sonner"
import { useCurrency } from "@/components/currency-provider"
import type { Product } from "@/types"

const needsSize = (p: Product) => p.variants.some((v) => v.type === "size")

interface FrequentlyBoughtTogetherProps {
  mainProduct: Product
  companions: Product[]
}

export function FrequentlyBoughtTogether({ mainProduct, companions }: FrequentlyBoughtTogetherProps) {
  const [checked, setChecked] = useState<Record<string, boolean>>(
    Object.fromEntries(companions.map((p) => [p.id, true]))
  )
  const { addItem } = useCart()
  const { formatUsdCents } = useCurrency()
  const usd = (dollars: number) => Math.round(dollars * 100)
  const selectedCompanions = companions.filter((p) => checked[p.id])
  const bundleProducts = [mainProduct, ...selectedCompanions]
  const totalPrice =
    (mainProduct.salePrice ?? mainProduct.price) +
    selectedCompanions.reduce((sum, p) => sum + (p.salePrice ?? p.price), 0)

  function handleAddAll() {
    const addable = bundleProducts.filter((p) => !needsSize(p))
    const skipped = bundleProducts.filter(needsSize)
    addable.forEach((p) => addItem({ productId: p.id }))
    if (addable.length > 0) {
      toast.success("Added to cart", {
        description: `${addable.length} item${addable.length === 1 ? "" : "s"} added to your cart`,
      })
    }
    if (skipped.length > 0) {
      toast.info("Size selection needed", {
        description: `Pick a size for ${skipped.map((p) => p.name).join(", ")} on their product page.`,
      })
    }
  }

  if (companions.length === 0) return null

  return (
    <Card>
      <CardContent className="pt-6">
        <h3 className="mb-4 text-lg font-semibold text-foreground">Frequently Bought Together</h3>
        <div className="flex flex-wrap items-center gap-3">
          {/* Main product */}
          <div className="flex flex-col items-center gap-2">
            <div className="relative size-24 overflow-hidden rounded-lg border border-border">
              <Image src={mainProduct.image} alt={mainProduct.name} fill className="object-cover" sizes="96px" />
            </div>
            <span className="max-w-24 truncate text-xs font-medium text-foreground">{mainProduct.name}</span>
            <span className="text-xs text-muted-foreground">{formatUsdCents(usd(mainProduct.salePrice ?? mainProduct.price))}</span>
          </div>

          {companions.map((companion) => (
            <div key={companion.id} className="flex items-center gap-3">
              <Plus className="size-4 text-muted-foreground shrink-0" />
              <div className="flex flex-col items-center gap-2">
                <div className="relative size-24 overflow-hidden rounded-lg border border-border">
                  <Image src={companion.image} alt={companion.name} fill className="object-cover" sizes="96px" />
                </div>
                <div className="flex items-center gap-1.5">
                  <Checkbox
                    id={`companion-${companion.id}`}
                    checked={checked[companion.id]}
                    onCheckedChange={(v) =>
                      setChecked((prev) => ({ ...prev, [companion.id]: v === true }))
                    }
                  />
                  <label htmlFor={`companion-${companion.id}`} className="max-w-20 truncate text-xs font-medium text-foreground cursor-pointer">
                    {companion.name}
                  </label>
                </div>
                <span className="text-xs text-muted-foreground">{formatUsdCents(usd(companion.salePrice ?? companion.price))}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
          <div>
            <span className="text-sm text-muted-foreground">Total: </span>
            <span className="text-lg font-bold text-foreground">{formatUsdCents(usd(totalPrice))}</span>
          </div>
          <Button onClick={handleAddAll} disabled={selectedCompanions.length === 0}>
            <Check className="mr-2 size-4" />
            Add All to Cart
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
