"use client"

import { Separator } from "@/components/ui/separator"
import { useCurrency } from "@/components/currency-provider"

interface OrderSummaryProps {
  subtotalCents: number
  shippingCents: number
  taxCents: number
  totalCents: number
  discountCents?: number
  taxLabel?: string
}

export function OrderSummary({ subtotalCents, shippingCents, taxCents, totalCents, discountCents = 0, taxLabel = "Est. tax" }: OrderSummaryProps) {
  const { formatUsdCents } = useCurrency()

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <h3 className="text-sm font-semibold text-foreground">Order Summary</h3>
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">Subtotal</span>
        <span className="text-foreground">{formatUsdCents(subtotalCents)}</span>
      </div>
      {discountCents > 0 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-chart-3">Discounts</span>
          <span className="text-chart-3">−{formatUsdCents(discountCents)}</span>
        </div>
      )}
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">Shipping</span>
        <span className="text-foreground">{shippingCents === 0 ? "Free" : formatUsdCents(shippingCents)}</span>
      </div>
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">{taxLabel}</span>
        <span className="text-foreground">{formatUsdCents(taxCents)}</span>
      </div>
      <Separator />
      <div className="flex items-center justify-between">
        <span className="text-base font-bold text-foreground">Total</span>
        <span className="text-lg font-bold text-foreground">{formatUsdCents(totalCents)}</span>
      </div>
    </div>
  )
}
