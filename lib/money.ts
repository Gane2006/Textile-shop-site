// Money handling helpers. All storage/transport is integer minor units.
// Conversion and formatting only happen at the edges.

export type StoreCurrency = "INR"
export const SUPPORTED_CURRENCIES: StoreCurrency[] = ["INR"]

/**
 * Catalogue prices are stored as USD minor units (a legacy of the data model),
 * so INR display converts them with a fixed shop rate. Keeping the rate constant
 * makes server-rendered and client-rendered prices agree exactly.
 */
export const USD_TO_INR = 83.4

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

/** Convert USD minor units to INR minor units (paise) at the shop rate. */
export const usdCentsToInrCents = (usdCents: number) => convertFromUsdCents(usdCents, USD_TO_INR, "INR")

/** Convert INR minor units (paise) back to USD minor units for storage. */
export const inrCentsToUsdCents = (inrCents: number) =>
  Math.round(inrCents / USD_TO_INR)

/**
 * Display helper for any catalogue/order amount: the shop shows Indian Rupees
 * everywhere, converting the USD minor units used by the data model.
 */
export function formatInr(usdCents: number, locale = "en-IN"): string {
  return formatMoney(usdCentsToInrCents(usdCents), "INR", locale)
}

/** Round half away from zero (banker's rounding is not what shoppers expect). */
export const roundHalfUp = (n: number) => (n < 0 ? -Math.round(Math.abs(n) + Number.EPSILON) : Math.round(n + Number.EPSILON))
