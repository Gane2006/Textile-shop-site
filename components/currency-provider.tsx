"use client"

import { createContext, useContext, useCallback, useEffect, useState, type ReactNode } from "react"
import { convertCents, formatMoney, SUPPORTED_CURRENCIES, type StoreCurrency } from "@/lib/money"

// Display-currency context. Server-rendered HTML always shows USD; after
// hydration the provider switches to the shopper's stored choice. Checkout
// re-converts server-side with the authoritative FX snapshot.

const FALLBACK_RATES: Record<string, number> = { USD: 1, EUR: 0.92, GBP: 0.79, INR: 83.4, JPY: 149.5 }
const STORAGE_KEY = "ember:currency"

interface CurrencyContextValue {
  currency: StoreCurrency
  setCurrency: (c: StoreCurrency) => void
  ratesSource: "live" | "fallback" | "static"
  formatUsdCents: (usdCents: number) => string
}

const CurrencyContext = createContext<CurrencyContextValue | null>(null)

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [currency, setCurrencyState] = useState<StoreCurrency>("USD")
  const [rates, setRates] = useState<Record<string, number>>(FALLBACK_RATES)
  const [ratesSource, setRatesSource] = useState<"live" | "fallback" | "static">("static")

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY) as StoreCurrency | null
      if (stored && SUPPORTED_CURRENCIES.includes(stored)) setCurrencyState(stored)
    } catch {
      // private mode — keep USD
    }
    fetch("/api/fx")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.rates) {
          setRates(json.rates)
          setRatesSource(json.source === "live" ? "live" : "fallback")
        }
      })
      .catch(() => {
        // keep static fallback
      })
  }, [])

  const setCurrency = useCallback((c: StoreCurrency) => {
    setCurrencyState(c)
    try {
      localStorage.setItem(STORAGE_KEY, c)
      document.cookie = `ember_currency=${c};path=/;max-age=31536000;samesite=lax`
    } catch {
      // ignore
    }
  }, [])

  const formatUsdCents = useCallback(
    (usdCents: number) => formatMoney(convertCents(usdCents, "USD", currency, rates), currency),
    [currency, rates],
  )

  return (
    <CurrencyContext.Provider value={{ currency, setCurrency, ratesSource, formatUsdCents }}>
      {children}
    </CurrencyContext.Provider>
  )
}

export function useCurrency() {
  const ctx = useContext(CurrencyContext)
  if (!ctx) throw new Error("useCurrency must be used within CurrencyProvider")
  return ctx
}
