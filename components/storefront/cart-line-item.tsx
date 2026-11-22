"use client"

import Link from "next/link"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { QuantitySelector } from "@/components/storefront/quantity-selector"
import { useCurrency } from "@/components/currency-provider"
import { Trash2, Bookmark, AlertTriangle } from "lucide-react"
import type { CartLineDTO } from "@/lib/cart"

interface CartLineItemProps {
  item: CartLineDTO
  onQuantityChange?: (lineId: string, quantity: number) => void
  onRemove?: (lineId: string) => void
  onSaveForLater?: (lineId: string) => void
}

export function CartLineItem({ item, onQuantityChange, onRemove, onSaveForLater }: CartLineItemProps) {
  const { formatUsdCents } = useCurrency()

  return (
    <div className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:gap-6">
      <Link href={`/products/${item.slug}`} className="relative block size-20 shrink-0 overflow-hidden rounded-xl bg-muted sm:size-24">
        <Image src={item.image} alt={item.name} fill className="object-cover" sizes="96px" />
      </Link>

      <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="flex flex-col gap-1">
          <Link href={`/products/${item.slug}`} className="font-medium text-foreground hover:underline">
            {item.name}
          </Link>
          {item.selectedVariants.length > 0 && (
            <p className="text-sm text-muted-foreground">{item.variantLabel}</p>
          )}
          <p className="text-sm text-muted-foreground">
            {formatUsdCents(item.unitPriceCents)} each
            {item.onSale && <span className="ml-2 text-xs font-semibold text-chart-4">Sale</span>}
          </p>
          {item.availableStock <= 5 && item.availableStock > 0 && (
            <p className="flex items-center gap-1 text-xs font-medium text-chart-4">
              <AlertTriangle className="size-3" /> Only {item.availableStock} left in stock
            </p>
          )}
          <div className="flex items-center gap-3 mt-1">
            {onSaveForLater && (
              <button
                onClick={() => onSaveForLater(item.lineId)}
                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary transition-colors"
              >
                <Bookmark className="size-3" />
                Save for Later
              </button>
            )}
          </div>
        </div>
        <div className="flex items-center gap-4">
          <QuantitySelector
            min={0}
            max={Math.max(item.availableStock, 1)}
            value={item.quantity}
            onChange={(qty) => onQuantityChange?.(item.lineId, qty)}
          />
          <span className="min-w-20 text-right font-semibold text-foreground">
            {formatUsdCents(item.lineTotalCents)}
          </span>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => onRemove?.(item.lineId)}
                  aria-label={`Remove ${item.name} from cart`}
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="size-4" />
                </Button>
              }
            />
            <TooltipContent>Remove</TooltipContent>
          </Tooltip>
        </div>
      </div>
    </div>
  )
}
