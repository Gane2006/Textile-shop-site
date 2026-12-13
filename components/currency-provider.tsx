"use client"

import { createContext, useContext, useMemo, type ReactNode } from "react"
import { formatInr, type StoreCurrency } from "@/lib/money"

// Display-currency context. The storefront trades only in Indian Rupees, so the
// provider is intentionally simple: every amount is formatted as INR from the
// USD minor units used by the catalogue and order data model.

const CURRENCY: StoreCurrency = "INR"

interface CurrencyContextValue {
  currency: StoreCurrency
  ratesSource: "live" | "fallback" | "static"
  formatUsdCents: (usdCents: number) => string
}

const CurrencyContext = createContext<CurrencyContextValue | null>(null)

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const value = useMemo<CurrencyContextValue>(
    () => ({
      currency: CURRENCY,
      ratesSource: "static",
      formatUsdCents: (usdCents: number) => formatInr(usdCents),
    }),
    [],
  )

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>
}

export function useCurrency() {
  const ctx = useContext(CurrencyContext)
  if (!ctx) throw new Error("useCurrency must be used within CurrencyProvider")
  return ctx
}
