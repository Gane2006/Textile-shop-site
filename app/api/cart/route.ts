import { NextResponse } from "next/server"
import { getCartSnapshot } from "@/lib/cart"
import { logger } from "@/lib/logger"

export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const snapshot = await getCartSnapshot()
    return NextResponse.json(snapshot)
  } catch (error) {
    logger.error("cart.read_failed", { error: error instanceof Error ? error.message : String(error) })
    return NextResponse.json({ error: { code: "internal", message: "Could not load cart." } }, { status: 500 })
  }
}
