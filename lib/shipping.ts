import "server-only"
import { env } from "@/lib/env"
import { logger } from "@/lib/logger"

// Server-side shipping rates. Real logic, no network required:
//   - standard: free over FREE_SHIPPING_THRESHOLD_CENTS (after discounts), else STANDARD_SHIPPING_CENTS
//   - a free_shipping discount (e.g. FREESHIP) comps the standard rate only
//   - express: flat EXPRESS_SHIPPING_CENTS, never comped by free-shipping discounts
// Carrier labels (Shippo) are attempted only when SHIPPO_API_KEY is set; see
// createExchangeLabel below. Without it, returns get an in-house RMA document.

export type ShippingMethodId = "standard" | "express"
export const SHIPPING_METHODS: ReadonlyArray<{ id: ShippingMethodId; name: string; estimate: string; priceCents: number }> = [
  { id: "standard", name: "Standard", estimate: "3–5 business days", priceCents: env.STANDARD_SHIPPING_CENTS },
  { id: "express", name: "Express", estimate: "1–2 business days", priceCents: env.EXPRESS_SHIPPING_CENTS },
]

export function computeShippingCents(input: {
  method: ShippingMethodId
  discountedSubtotalCents: number
  freeShippingApplied: boolean
}): number {
  const { method, discountedSubtotalCents, freeShippingApplied } = input
  if (method === "express") return env.EXPRESS_SHIPPING_CENTS
  if (freeShippingApplied) return 0
  if (discountedSubtotalCents >= env.FREE_SHIPPING_THRESHOLD_CENTS) return 0
  return env.STANDARD_SHIPPING_CENTS
}

// ── Label generation (best-effort, never blocks the exchange flow) ─────────

export interface ExchangeLabelResult {
  carrier: string | null
  labelUrl: string | null
  rmaDocument: "shippo_label" | "inhouse_rma"
}

/**
 * Purchase a prepaid return label from Shippo for an exchange shipment.
 * Without SHIPPO_API_KEY we return an in-house RMA instruction instead of
 * pretending a carrier label exists.
 */
export async function createExchangeLabel(input: {
  rmaCode: string
  toName: string
  toStreet: string
  toCity: string
  toState: string
  toZip: string
  toCountry: string
  parcelWeightGrams: number
}): Promise<ExchangeLabelResult> {
  if (!env.shippoEnabled) {
    return { carrier: null, labelUrl: null, rmaDocument: "inhouse_rma" }
  }
  try {
    const shipmentRes = await fetch("https://api.goshippo.com/shipments/", {
      method: "POST",
      headers: { Authorization: `ShippoToken ${env.SHIPPO_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        address_from: {
          name: input.toName,
          street1: input.toStreet,
          city: input.toCity,
          state: input.toState,
          zip: input.toZip,
          country: input.toCountry,
        },
        address_to: { name: "Lakshimi Textiles Returns Center", street1: "1 Commerce Park", city: "Edison", state: "NJ", zip: "08817", country: "US" },
        parcels: [{ length: "10", width: "8", height: "4", distance_unit: "in", weight: String(Math.max(1, Math.round(input.parcelWeightGrams / 28.35))), mass_unit: "oz" }],
        async: false,
        shipment_date: new Date().toISOString().slice(0, 10),
        note: `Return authorization ${input.rmaCode}`,
      }),
    })
    if (!shipmentRes.ok) throw new Error(`shippo shipments ${shipmentRes.status}`)
    const shipment = (await shipmentRes.json()) as { rates?: Array<{ object_id: string; provider: string; provider_image_75?: string }> }
    const rate = shipment.rates?.[0]
    if (!rate) throw new Error("shippo returned no rates")
    const txRes = await fetch("https://api.goshippo.com/transactions/", {
      method: "POST",
      headers: { Authorization: `ShippoToken ${env.SHIPPO_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ rate: rate.object_id, label_file_type: "PDF", async: false }),
    })
    if (!txRes.ok) throw new Error(`shippo transactions ${txRes.status}`)
    const tx = (await txRes.json()) as { label_url?: string }
    return { carrier: rate.provider, labelUrl: tx.label_url ?? null, rmaDocument: "shippo_label" }
  } catch (error) {
    logger.error("shippo.label_failed", { rmaCode: input.rmaCode, error: error instanceof Error ? error.message : String(error) })
    return { carrier: null, labelUrl: null, rmaDocument: "inhouse_rma" }
  }
}
