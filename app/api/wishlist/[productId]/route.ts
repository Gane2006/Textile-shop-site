import { NextResponse } from "next/server"
import { z } from "zod"
import { mutationGuard, clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { removeFromWishlist, getWishlist } from "@/lib/wishlist"
import { jsonError } from "@/app/api/cart/helper"
import { logger } from "@/lib/logger"

export const dynamic = "force-dynamic"

export async function DELETE(req: Request, { params }: { params: Promise<{ productId: string }> }) {
  const guard = mutationGuard(req)
  if (!guard.ok) return jsonError(guard.error, "Request not allowed.", guard.status)
  const limit = await rateLimit("wishlist", clientIp(req), 60, 60)
  if (!limit.allowed) return jsonError("rate_limited", "Too many requests.", 429)
  const { productId } = await params
  if (!z.string().min(1).max(64).safeParse(productId).success) return jsonError("invalid_input", "Invalid product.", 400)
  try {
    await removeFromWishlist(productId)
    const items = await getWishlist()
    return NextResponse.json({ items })
  } catch (error) {
    logger.error("wishlist.remove_failed", { error: error instanceof Error ? error.message : String(error) })
    return jsonError("internal", "Could not update wishlist.", 500)
  }
}
