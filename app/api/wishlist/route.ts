import { NextResponse } from "next/server"
import { z } from "zod"
import { mutationGuard, clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { getWishlist, addToWishlist } from "@/lib/wishlist"
import { jsonError } from "@/app/api/cart/helper"
import { logger } from "@/lib/logger"

export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const items = await getWishlist()
    return NextResponse.json({ items })
  } catch (error) {
    logger.error("wishlist.read_failed", { error: error instanceof Error ? error.message : String(error) })
    return jsonError("internal", "Could not load wishlist.", 500)
  }
}

const addSchema = z.object({ productId: z.string().min(1).max(64) })

export async function POST(req: Request) {
  const guard = mutationGuard(req)
  if (!guard.ok) return jsonError(guard.error, "Request not allowed.", guard.status)
  const limit = await rateLimit("wishlist", clientIp(req), 60, 60)
  if (!limit.allowed) return jsonError("rate_limited", "Too many requests.", 429)
  const body = await req.json().catch(() => null)
  const parsed = addSchema.safeParse(body)
  if (!parsed.success) return jsonError("invalid_input", "Invalid product.", 400)
  try {
    await addToWishlist(parsed.data.productId)
    const items = await getWishlist()
    return NextResponse.json({ items })
  } catch (error) {
    if (error instanceof Error && error.message === "product_not_found") return jsonError("product_not_found", "That product no longer exists.", 404)
    logger.error("wishlist.add_failed", { error: error instanceof Error ? error.message : String(error) })
    return jsonError("internal", "Could not update wishlist.", 500)
  }
}
