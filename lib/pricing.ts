import "server-only"
import { computeDiscounts, type PricingLine, type DiscountApplication } from "@/lib/discounts"
import { computeShippingCents, type ShippingMethodId } from "@/lib/shipping"
import { taxRateFor } from "@/lib/tax"
import { roundHalfUp } from "@/lib/money"

// Server-only totals pipeline. The client NEVER submits prices, discounts,
// shipping, tax or totals — it submits productIds/variantIds/quantities and an
// address; this module derives everything else from the database.

export interface TotalsInput {
  lines: PricingLine[]
  discountCodes: string[]
  shippingMethod: ShippingMethodId
  shipToCountry?: string | null
  shipToState?: string | null
  customerId?: string | null
}

export interface Totals {
  lines: PricingLine[]
  subtotalCents: number
  applications: DiscountApplication[]
  rejectedDiscounts: Array<{ code: string; reason: string }>
  totalDiscountCents: number
  discountedSubtotalCents: number
  freeShipping: boolean
  shippingCents: number
  shippingMethod: ShippingMethodId
  taxRate: number
  taxCents: number
  totalCents: number
}

export async function computeTotals(input: TotalsInput): Promise<Totals> {
  const subtotalCents = input.lines.reduce((sum, l) => sum + l.unitPriceCents * l.quantity, 0)

  const discount = await computeDiscounts({ codes: input.discountCodes, lines: input.lines, customerId: input.customerId })
  const discountedSubtotalCents = Math.max(0, subtotalCents - discount.totalDiscountCents)

  const shippingCents = computeShippingCents({
    method: input.shippingMethod,
    discountedSubtotalCents,
    freeShippingApplied: discount.freeShipping,
  })

  const taxRate = taxRateFor(input.shipToCountry, input.shipToState)
  const taxCents = roundHalfUp(discountedSubtotalCents * taxRate)

  const totalCents = discountedSubtotalCents + shippingCents + taxCents

  return {
    lines: input.lines,
    subtotalCents,
    applications: discount.applications,
    rejectedDiscounts: discount.rejected,
    totalDiscountCents: discount.totalDiscountCents,
    discountedSubtotalCents,
    freeShipping: discount.freeShipping,
    shippingCents,
    shippingMethod: input.shippingMethod,
    taxRate,
    taxCents,
    totalCents,
  }
}
