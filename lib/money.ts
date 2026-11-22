// Money handling helpers. All storage/transport is integer minor units.
// Conversion and formatting only happen at the edges.

export type StoreCurrency = "USD" | "EUR" | "GBP" | "INR" | "JPY"
export const SUPPORTED_CURRENCIES: StoreCurrency[] = ["USD", "EUR", "GBP", "INR", "JPY"]

const ZERO_DECIMAL: ReadonlySet<string> = new Set(["JPY"])

export const currencyFractionDigits = (currency: string) => (ZERO_DECIMAL.has(currency) ? 0 : 2)

/** Convert USD minor units to target-currency minor units using a rate (units per 1 USD). */
export function convertFromUsdCents(usdCents: number, rate: number, currency: string): number {
  const digits = currencyFractionDigits(currency)
  const usd = usdCents / 100
  const converted = usd * rate
  const factor = 10 ** digits
  return Math.round(converted * factor)
}

/** Convert minor units across currencies given USD-based rates (rate[x] = units of x per 1 USD; USD itself is 1). */
export function convertCents(amountCents: number, from: string, to: string, usdRates: Record<string, number>): number {
  if (from === to) return amountCents
  const fromRate = from === "USD" ? 1 : usdRates[from]
  const toRate = to === "USD" ? 1 : usdRates[to]
  if (!fromRate || !toRate) throw new Error(`Missing FX rate ${from}→${to}`)
  // normalize to USD then to target, preserving minor-unit precision
  const fromDigits = currencyFractionDigits(from)
  const toDigits = currencyFractionDigits(to)
  const usd = amountCents / 10 ** fromDigits / fromRate
  return Math.round(usd * toRate * 10 ** toDigits)
}

export function formatMoney(amountCents: number, currency: string, locale = "en-US"): string {
  const digits = currencyFractionDigits(currency)
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amountCents / 10 ** digits)
}

/** Round half away from zero (banker's rounding is not what shoppers expect). */
export const roundHalfUp = (n: number) => Math.round(n + Number.EPSILON * Math.sign(n))
