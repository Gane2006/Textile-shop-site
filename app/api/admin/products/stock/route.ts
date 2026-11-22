import { NextResponse } from "next/server"
import { adminStockUpdateSchema } from "@/lib/validators"
import { requireRole, AuthError } from "@/lib/auth"
import { mutationGuard, clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { db } from "@/lib/db"
import { logger } from "@/lib/logger"

export const dynamic = "force-dynamic"

export async function PATCH(req: Request) {
  const guard = mutationGuard(req)
  if (!guard.ok) return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  const rl = await rateLimit("admin-stock", clientIp(req), 60, 60)
  if (!rl.allowed) return NextResponse.json({ error: { code: "rate_limited", message: "Too many requests." } }, { status: 429 })

  let staff
  try {
    staff = await requireRole("staff", "admin")
  } catch (error) {
    if (error instanceof AuthError) {
      const status = error.code === "not_authenticated" ? 401 : 403
      return NextResponse.json({ error: { code: error.code, message: error.message } }, { status })
    }
    throw error
  }

  const body = await req.json().catch(() => null)
  const parsed = adminStockUpdateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "invalid_input", message: parsed.error.issues[0]?.message ?? "Invalid input." } }, { status: 400 })
  }
  const { productId, variantId, stock } = parsed.data

  if (variantId) {
    const variant = await db.variant.findUnique({ where: { id: variantId }, select: { id: true, productId: true } })
    if (!variant || variant.productId !== productId) {
      return NextResponse.json({ error: { code: "not_found", message: "Variant not found for this product." } }, { status: 404 })
    }
    await db.variant.update({ where: { id: variantId }, data: { stock } })
  } else {
    const product = await db.product.findUnique({ where: { id: productId }, select: { id: true } })
    if (!product) return NextResponse.json({ error: { code: "not_found", message: "Product not found." } }, { status: 404 })
    await db.product.update({ where: { id: productId }, data: { stock } })
  }

  logger.info("admin.products.stock_updated", { productId, variantId: variantId ?? null, stock, by: staff.id })
  return NextResponse.json({ ok: true })
}
