import { NextResponse } from "next/server"
import { checkoutSchema } from "@/lib/validators"
import { getSessionCustomer } from "@/lib/auth"
import { mutationGuard, clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { createPendingOrder, createStripeCheckoutSession, stripeEnabled, devPaymentsEnabled, finalizePaidOrder, CheckoutError } from "@/lib/checkout"
import { logger } from "@/lib/logger"

export const dynamic = "force-dynamic"

// POST creates a pending order from the server-side cart + returns a Stripe
// Checkout URL (or, when Stripe is not configured and dev payments are
// explicitly enabled outside production, finalizes the order in place).
export async function POST(req: Request) {
  const guard = mutationGuard(req)
  if (!guard.ok) return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  const rl = await rateLimit("checkout", clientIp(req), 10, 60)
  if (!rl.allowed) return NextResponse.json({ error: { code: "rate_limited", message: "Too many checkout attempts. Please slow down." } }, { status: 429 })

  const body = await req.json().catch(() => null)
  const parsed = checkoutSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "invalid_input", message: parsed.error.issues[0]?.message ?? "Check your details and try again." } }, { status: 400 })
  }

  // Gate BEFORE creating anything: no order, no reservation when payments cannot happen.
  const canStripe = stripeEnabled()
  const canDev = devPaymentsEnabled()
  if (!canStripe && !canDev) {
    return NextResponse.json({ error: { code: "payments_not_configured", message: "Card payments are not configured in this environment. Set STRIPE_SECRET_KEY to enable checkout." } }, { status: 503 })
  }

  const session = await getSessionCustomer()
  try {
    const { orderId, orderNumber } = await createPendingOrder(session?.id ?? null, parsed.data)

    if (canStripe) {
      const url = await createStripeCheckoutSession(orderId)
      return NextResponse.json({ url, orderNumber })
    }

    logger.warn("checkout.dev_payments_used", { orderId, orderNumber })
    await finalizePaidOrder(orderId)
    return NextResponse.json({ dev: true, orderNumber, orderId })
  } catch (error) {
    if (error instanceof CheckoutError) {
      const status = error.code === "insufficient_stock" ? 409 : error.code === "cart_empty" ? 400 : 500
      return NextResponse.json({ error: { code: error.code, message: error.message } }, { status })
    }
    logger.error("checkout.failed", { error: error instanceof Error ? error.message : String(error) })
    return NextResponse.json({ error: { code: "checkout_failed", message: "Could not start checkout. Please try again." } }, { status: 500 })
  }
}
