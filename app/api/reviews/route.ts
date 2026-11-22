import { NextResponse } from "next/server"
import { reviewSubmitSchema } from "@/lib/validators"
import { getSessionCustomer } from "@/lib/auth"
import { mutationGuard, clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { db } from "@/lib/db"
import { logger } from "@/lib/logger"

export const dynamic = "force-dynamic"

// Customer-submitted review. Lands in the moderation queue (status=pending);
// nothing appears on the storefront until a staff member approves it.
export async function POST(req: Request) {
  const guard = mutationGuard(req)
  if (!guard.ok) return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  const rl = await rateLimit("reviews", clientIp(req), 10, 3600)
  if (!rl.allowed) return NextResponse.json({ error: { code: "rate_limited", message: "Too many reviews submitted. Try again later." } }, { status: 429 })

  const session = await getSessionCustomer()
  if (!session) return NextResponse.json({ error: { code: "not_authenticated", message: "Sign in to write a review." } }, { status: 401 })

  const body = await req.json().catch(() => null)
  const parsed = reviewSubmitSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "invalid_input", message: parsed.error.issues[0]?.message ?? "Invalid review." } }, { status: 400 })
  }
  const { productId, rating, title, body: reviewBody } = parsed.data

  const product = await db.product.findUnique({ where: { id: productId }, select: { id: true } })
  if (!product) return NextResponse.json({ error: { code: "not_found", message: "Product not found." } }, { status: 404 })

  const existing = await db.review.findFirst({ where: { customerId: session.id, productId }, select: { id: true } })
  if (existing) return NextResponse.json({ error: { code: "already_reviewed", message: "You already reviewed this product." } }, { status: 409 })

  // Verified-purchase signal: a delivered/paid order containing this product.
  const purchase = await db.orderItem.findFirst({
    where: { productId, order: { customerId: session.id, paymentStatus: "paid" } },
    select: { id: true },
  })

  const review = await db.review.create({
    data: {
      productId,
      customerId: session.id,
      author: session.name,
      rating,
      title: title.trim(),
      body: reviewBody.trim(),
      status: "pending",
      verifiedPurchase: Boolean(purchase),
    },
    select: { id: true },
  })

  logger.info("reviews.submitted", { reviewId: review.id, productId, customerId: session.id, verifiedPurchase: Boolean(purchase) })
  return NextResponse.json({ ok: true, id: review.id, status: "pending" }, { status: 201 })
}
