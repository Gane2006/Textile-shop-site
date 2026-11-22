import { NextResponse } from "next/server"
import { getUsdRates } from "@/lib/currency"
import { SUPPORTED_CURRENCIES } from "@/lib/money"

// Public, cacheable FX snapshot (no secrets). Used by the client currency
// provider for display conversion. Checkout does its own server-side conversion.
export async function GET() {
  const { rates, source } = await getUsdRates()
  return NextResponse.json(
    { base: "USD", rates: { USD: 1, ...rates }, source, supported: SUPPORTED_CURRENCIES },
    { headers: { "Cache-Control": "public, max-age=300, s-maxage=300" } },
  )
}
