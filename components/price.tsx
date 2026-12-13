"use client"

import { useCurrency } from "@/components/currency-provider"

// Formats catalogue minor units (stored in USD cents) as Indian Rupees.
export function Price({ cents, className }: { cents: number; className?: string }) {
  const { formatUsdCents } = useCurrency()
  return <span className={className}>{formatUsdCents(cents)}</span>
}

/** Convenience for the dollars-based DTOs that flow through the UI. */
export function PriceFromUsd({ usd, className }: { usd: number; className?: string }) {
  return <Price cents={Math.round(usd * 100)} className={className} />
}
