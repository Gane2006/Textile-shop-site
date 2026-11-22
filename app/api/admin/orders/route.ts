import { NextResponse } from "next/server"
import { z } from "zod"
import { adminOrderStatusSchema } from "@/lib/validators"
import { requireRole, AuthError } from "@/lib/auth"
import { mutationGuard, clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { db } from "@/lib/db"
import { restockForOrder, releaseReservationsForOrder } from "@/lib/inventory"
import { sendEmail } from "@/lib/email"
import { escapeHtml } from "@/lib/email-templates"
import { logger } from "@/lib/logger"
import { randomUUID } from "crypto"

export const dynamic = "force-dynamic"

export async function PATCH(req: Request) {
  const guard = mutationGuard(req)
  if (!guard.ok) return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  const rl = await rateLimit("admin-orders", clientIp(req), 60, 60)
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
  const parsed = adminOrderStatusSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "invalid_input", message: parsed.error.issues[0]?.message ?? "Invalid input." } }, { status: 400 })
  }
  const { orderId, status, trackingNumber } = parsed.data

  const order = await db.order.findUnique({ where: { id: orderId }, include: { items: true } })
  if (!order) return NextResponse.json({ error: { code: "not_found", message: "Order not found." } }, { status: 404 })

  const from = order.status
  const data: Record<string, unknown> = { status }
  if (trackingNumber !== undefined) data.trackingNumber = trackingNumber.trim() || null

  // Paid order cancelled → attempt full Stripe refund; otherwise honest manual-refund note.
  let refundOutcome: "stripe" | "manual" | "none" = "none"
  if (status === "cancelled" && from !== "cancelled" && order.paymentStatus === "paid") {
    let refunded = false
    if (process.env.STRIPE_SECRET_KEY && order.stripePaymentIntentId) {
      try {
        const Stripe = (await import("stripe")).default
        const stripe = new Stripe(process.env.STRIPE_SECRET_KEY)
        await stripe.refunds.create({
          payment_intent: order.stripePaymentIntentId,
          amount: order.totalCents,
          metadata: { orderNumber: order.orderNumber },
        })
        refunded = true
      } catch (error) {
        logger.error("admin.orders.stripe_refund_failed", { orderId, error: error instanceof Error ? error.message : String(error) })
      }
    }
    data.paymentStatus = refunded ? "refunded" : "partially_refunded"
    // Paid orders already decremented stock — put it back, and drop any holds.
    await restockForOrder(orderId)
    await releaseReservationsForOrder(orderId)
    refundOutcome = refunded ? "stripe" : "manual"
  } else if (status === "cancelled" && from !== "cancelled") {
    // Unpaid cancellation: just release reservations.
    await releaseReservationsForOrder(orderId)
  }

  // Append an audit note to the order's notes array.
  const notes = Array.isArray(order.notes) ? (order.notes as Array<Record<string, unknown>>) : []
  const noteMessage = status === "cancelled" && refundOutcome !== "none"
    ? `Status: ${from} → cancelled. ${refundOutcome === "stripe" ? "Full Stripe refund issued." : "Refund required manually (no Stripe payment intent or keys)."}`
    : `Status: ${from} → ${status}${trackingNumber ? ` · tracking ${trackingNumber.trim()}` : ""}.`
  data.notes = [
    ...notes,
    { id: randomUUID(), message: noteMessage, author: staff.email, date: new Date().toISOString() },
  ] as unknown as object

  const updated = await db.order.update({ where: { id: orderId }, data: data as Parameters<typeof db.order.update>[0]["data"] })

  // Fulfillment email when the order ships.
  if (status === "shipped" && from !== "shipped") {
    const tracking = (trackingNumber ?? updated.trackingNumber ?? "").trim()
    await sendEmail({
      to: order.email,
      subject: `Your order ${order.orderNumber} has shipped`,
      html: `<p>Good news — order <strong>${escapeHtml(order.orderNumber)}</strong> is on its way.</p>${tracking ? `<p>Tracking: <strong>${escapeHtml(tracking)}</strong></p>` : ""}<p>Track it any time from your account.</p>`,
      text: `Order ${order.orderNumber} shipped.${tracking ? ` Tracking: ${tracking}` : ""}`,
    }).catch(() => undefined)
  }

  logger.info("admin.orders.status_updated", { orderId, orderNumber: order.orderNumber, from, to: status, by: staff.id, refundOutcome })
  return NextResponse.json({ ok: true, order: { id: updated.id, status: updated.status, paymentStatus: updated.paymentStatus }, refundOutcome })
}
