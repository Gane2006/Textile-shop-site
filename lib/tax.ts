import "server-only"
import { env } from "@/lib/env"

// Destination-tax table. Rates are combined-average approximations for
// development and demos — NOT filing-grade. Enable Stripe Tax
// (STRIPE_TAX_ENABLED=true) or swap in Avalara for statutory accuracy.
// When a jurisdiction is unknown we fall back to STORE_DEFAULT_TAX_RATE.
// Shipping is not taxed (varies by jurisdiction; documented limitation).

const US_COMBINED_AVG: Record<string, number> = {
  CA: 0.0860, NY: 0.0885, TX: 0.0820, WA: 0.0920, IL: 0.0870, FL: 0.0695,
  NJ: 0.0663, GA: 0.0735, CO: 0.0777, AZ: 0.0825, NYC: 0.0887, OR: 0.0,
  MT: 0.0, NH: 0.0, DE: 0.0, AK: 0.0, // no statewide sales tax
}

const COUNTRY_DEFAULT: Record<string, number> = {
  DE: 0.19, FR: 0.2, ES: 0.21, IT: 0.22, NL: 0.21, BE: 0.21, AT: 0.2, PT: 0.23,
  IE: 0.23, FI: 0.24, GR: 0.24, GB: 0.2, UK: 0.2, AU: 0.1, CA: 0.05, NZ: 0.15,
  SG: 0.09, JP: 0.1, AE: 0.05,
  IN: 0.18, // GST — see README (dual 12%/18% slabs not modelled)
}

export function taxRateFor(country: string | undefined | null, state?: string | null): number {
  const cc = (country ?? "").trim().toUpperCase()
  if (cc === "US" || cc === "USA") {
    const ss = (state ?? "").trim().toUpperCase()
    return US_COMBINED_AVG[ss] ?? env.STORE_DEFAULT_TAX_RATE
  }
  return COUNTRY_DEFAULT[cc] ?? env.STORE_DEFAULT_TAX_RATE
}
