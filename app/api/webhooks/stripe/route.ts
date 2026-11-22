import { NextResponse } from "next/server"
import Stripe from "stripe"
import { env } from "@/lib/env"
import { db } from "@/lib/db"
import { logger } from "@/lib/logger"
import { finalizePaidOrder, cancelPendingOrder, markOrderRefunded } from "@/lib/checkout"

export const dynamic = "force-dynamic"

// Stripe webhook receiver. Signature verification is the authentication here —
// this route is intentionally NOT behind the browser mutation guard.
// Idempotent: every event id is persisted before processing; duplicates are
// acknowledged and dropped.

export async function POST(req: Request) {
  if (!env.stripeEnabled || !env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json({ error: "Webhook not configured" }, { status: 503 })
  }

  const signature = req.headers.get("stripe-signature")
  if (!signature) return NextResponse.json({ error: "Missing signature" }, { status: 400 })

  const raw = await req.text()
  const stripe = new Stripe(env.STRIPE_SECRET_KEY)

  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(raw, signature, env.STRIPE_WEBHOOK_SECRET)
  } catch (error) {
    logger.warn("webhook.bad_signature", { error: error instanceof Error ? error.message : String(error) })
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 })
  }

  // Idempotency gate — insert first; a unique violation means we already handled it.
  try {
    await db.webhookEvent.create({ data: { eventId: event.id, type: event.type } })
  } catch {
    return NextResponse.json({ received: true, duplicate: true })
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session
        const orderId = session.metadata?.orderId
        const orderNumber = session.metadata?.orderNumber
        if (orderId) {
          // Attach the payment intent for refunds later.
          await db.order.update({
            where: { id: orderId },
            data: {
              stripePaymentIntentId: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null,
            },
          }).catch(() => undefined)
          await finalizePaidOrder(orderId)
          logger.info("webhook.order_finalized", { orderId, orderNumber })
        }
        break
      }
      case "checkout.session.expired": {
        const session = event.data.object as Stripe.Checkout.Session
        const orderId = session.metadata?.orderId
        if (orderId) await cancelPendingOrder(orderId, "checkout_session_expired")
        break
      }
      case "charge.refunded": {
        const charge = event.data.object as Stripe.Charge
        const pi = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id
        if (pi) await markOrderRefunded(pi)
        break
      }
      default:
        logger.info("webhook.unhandled_event", { type: event.type })
    }
    await db.webhookEvent.update({ where: { eventId: event.id }, data: { processedAt: new Date() } })
    return NextResponse.json({ received: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    logger.error("webhook.processing_failed", { eventId: event.id, type: event.type, error: message })
    await db.webhookEvent.update({ where: { eventId: event.id }, data: { error: message.slice(0, 1000) } }).catch(() => undefined)
    return NextResponse.json({ error: "Processing failed" }, { status: 500 })
  }
}
