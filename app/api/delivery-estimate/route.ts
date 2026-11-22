import { NextResponse } from "next/server"
import { z } from "zod"
import { zoneForZip, estimateDeliveryRange } from "@/lib/delivery"
import { rateLimit } from "@/lib/rate-limit"
import { clientIp } from "@/lib/request-guards"
import { jsonError } from "@/app/api/cart/helper"

export const dynamic = "force-dynamic"

const querySchema = z.object({
  zip: z.string().min(3).max(12),
  country: z.enum(["US", "IN", "GB", "DE", "FR", "ES", "IT", "NL", "AU", "CA", "JP", "SG", "AE"]).default("US"),
})

export async function GET(req: Request) {
  const limit = await rateLimit("delivery-estimate", clientIp(req), 30, 60)
  if (!limit.allowed) return jsonError("rate_limited", "Too many requests.", 429)

  const url = new URL(req.url)
  const parsed = querySchema.safeParse({ zip: url.searchParams.get("zip") ?? "", country: url.searchParams.get("country") ?? "US" })
  if (!parsed.success) return jsonError("invalid_zip", "Enter a valid postal code.", 400)

  const zone = zoneForZip(parsed.data.country, parsed.data.zip)
  if (!zone) return jsonError("invalid_zip", "That doesn't look like a valid postal code for the selected country.", 400)

  const range = estimateDeliveryRange(new Date(), zone.minDays, zone.maxDays)
  return NextResponse.json({ ...range, zoneLabel: zone.zoneLabel, minDays: zone.minDays, maxDays: zone.maxDays })
}
