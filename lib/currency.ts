import "server-only"
import { env } from "@/lib/env"
import { logger } from "@/lib/logger"

// FX rates (USD base) from Frankfurter (ECB reference rates, no API key).
// Cached in-process for FX_CACHE_TTL_SECONDS; static fallback keeps the shop
// usable if the provider is unreachable (clearly logged, documented).

const FALLBACK_RATES: Record<string, number> = { EUR: 0.92, GBP: 0.79, INR: 83.4, JPY: 149.5 }

let cache: { fetchedAt: number; rates: Record<string, number>; source: "live" | "fallback" } | null = null

export async function getUsdRates(): Promise<{ rates: Record<string, number>; source: "live" | "fallback" }> {
  const now = Date.now()
  if (cache && now - cache.fetchedAt < env.FX_CACHE_TTL_SECONDS * 1000) {
    return { rates: cache.rates, source: cache.source }
  }
  try {
    const url = env.FX_RATES_URL.includes("base=") ? env.FX_RATES_URL : `${env.FX_RATES_URL}?base=USD`
    const res = await fetch(url, { next: { revalidate: env.FX_CACHE_TTL_SECONDS } })
    if (!res.ok) throw new Error(`FX provider ${res.status}`)
    const json = (await res.json()) as { base?: string; rates?: Record<string, number> }
    if (!json.rates) throw new Error("FX provider payload missing rates")
    // We always request with base=USD explicitly.
    cache = { fetchedAt: now, rates: json.rates, source: "live" }
    return { rates: json.rates, source: "live" }
  } catch (error) {
    logger.warn("fx.fallback_rates", { error: error instanceof Error ? error.message : String(error) })
    cache = { fetchedAt: now, rates: FALLBACK_RATES, source: "fallback" }
    return { rates: FALLBACK_RATES, source: "fallback" }
  }
}

export async function getUsdRate(currency: string): Promise<number> {
  if (currency === "USD") return 1
  const { rates } = await getUsdRates()
  const rate = rates[currency]
  if (!rate) throw new Error(`Unsupported currency: ${currency}`)
  return rate
}
