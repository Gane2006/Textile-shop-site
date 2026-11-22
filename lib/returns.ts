import "server-only"
import { db } from "@/lib/db"
import { logger } from "@/lib/logger"
import { sendEmail } from "@/lib/email"
import { escapeHtml, moneyFromCents } from "@/lib/email-templates"
import { sizeRank } from "@/lib/fit/scoring"

// Returns & exchanges (RMA). One state machine used by both the customer
// request flow and the admin console:
//
//   requested → approved → in_transit → received → refunded | completed
//   requested → denied
//
// Stock: approving an EXCHANGE reserves the replacement size (kind="exchange",
// 14d TTL) so it can't be oversold while the customer ships the original back.
// Receiving the parcel restocks the returned items. Completing an exchange
// decrements physical stock for the replacement and records FitOutcomes
// (result "exchanged-up" / "exchanged-down") so Fit Passport keeps learning.

export class ReturnError extends Error {
  constructor(public code: string, message: string) {
    super(message)
    this.name = "ReturnError"
  }
}

export interface ReturnLineInput {
  orderItemId: string
  quantity: number
  exchangeToVariantId?: string
}

const SIZE_VARIANT_TYPE = "size"

export async function createReturnRequest(customerId: string | null, input: {
  orderNumber: string
  type: "return" | "exchange"
  reason: string
  details: string
  items: ReturnLineInput[]
}) {
  const order = await db.order.findUnique({
    where: { orderNumber: input.orderNumber.trim().toUpperCase() },
    include: { items: true },
  })
  if (!order) throw new ReturnError("order_not_found", "We couldn't find that order.")
  if (customerId && order.customerId !== customerId) throw new ReturnError("forbidden", "That order belongs to a different account.")
  if (order.paymentStatus !== "paid") throw new ReturnError("not_paid", "Only paid orders can be returned.")
  if (!["processing", "shipped", "delivered"].includes(order.status)) {
    throw new ReturnError("bad_status", "This order isn't eligible for a return or exchange.")
  }

  // Validate requested lines against the order.
  const itemMap = new Map(order.items.map((i) => [i.id, i]))
  const lines: Array<{ orderItemId: string; name: string; quantity: number; reason: string; unitPriceCents: number; productId: string | null; variantLabel: string; exchangeToVariantId?: string }> = []
  for (const line of input.items) {
    const item = itemMap.get(line.orderItemId)
    if (!item) throw new ReturnError("bad_item", "One of the selected items is not part of this order.")
    if (line.quantity < 1 || line.quantity > item.quantity) {
      throw new ReturnError("bad_quantity", `Quantity for "${item.name}" must be between 1 and ${item.quantity}.`)
    }
    if (input.type === "exchange") {
      if (!line.exchangeToVariantId) throw new ReturnError("exchange_target_required", "Choose the replacement size for each exchanged item.")
      const target = await db.variant.findUnique({ where: { id: line.exchangeToVariantId } })
      if (!target || target.productId !== item.productId) {
        throw new ReturnError("bad_exchange_target", "The replacement size must belong to the same product.")
      }
      if (target.type !== SIZE_VARIANT_TYPE) throw new ReturnError("bad_exchange_target", "Only size variants can be exchanged.")
      if (target.value === item.variantLabel) {
        throw new ReturnError("same_size", "Choose a different size for the exchange.")
      }
      if (target.stock <= 0) throw new ReturnError("exchange_out_of_stock", `Size ${target.value} is out of stock right now. We'll notify you when it's back.`)
    }
    lines.push({
      orderItemId: item.id,
      name: item.name,
      quantity: line.quantity,
      reason: input.reason,
      unitPriceCents: item.unitPriceCents,
      productId: item.productId,
      variantLabel: item.variantLabel,
      exchangeToVariantId: line.exchangeToVariantId,
    })
  }
  if (lines.length === 0) throw new ReturnError("no_items", "Select at least one item.")

  const refundCents = input.type === "return"
    ? lines.reduce((sum, l) => sum + l.unitPriceCents * l.quantity, 0)
    : 0 // exchanges replace, they don't refund

  const rmaCode = `RMA-${Math.random().toString(36).slice(2, 8).toUpperCase()}`
  const created = await db.returnRequest.create({
    data: {
      rmaCode,
      orderId: order.id,
      customerId: order.customerId,
      email: order.email,
      type: input.type,
      reason: input.reason,
      details: input.details.slice(0, 2000),
      items: lines as unknown as object,
      refundMethod: "original",
      refundCents,
    },
  })

  await sendEmail({
    to: order.email,
    subject: `Your ${input.type === "exchange" ? "exchange" : "return"} ${rmaCode} is registered`,
    html: `<p>Hi,</p><p>We've registered your ${input.type} <strong>${rmaCode}</strong> for order <strong>${escapeHtml(order.orderNumber)}</strong> (${lines.length} item${lines.length === 1 ? "" : "s"}${input.type === "return" ? `, refund ${moneyFromCents(refundCents)}` : ""}).</p><p>We'll email you when it's approved and ${input.type === "exchange" ? "your replacement ships" : "your refund is on the way"}.${order.fitGuarantee && input.reason === "doesnt-fit" ? " Your Fit Guarantee covers shipping on this exchange." : ""}</p>`,
    text: `RMA ${rmaCode} registered for order ${order.orderNumber}.`,
  }).catch((error) => logger.error("returns.email_failed", { rmaCode, error: String(error) }))

  logger.info("returns.requested", { rmaCode, orderNumber: order.orderNumber, type: input.type, reason: input.reason })
  return { rmaCode: created.rmaCode, refundCents }
}

/** Admin or system: approve a request. Exchanges reserve the replacement now. */
export async function approveReturn(rmaCode: string) {
  const rma = await db.returnRequest.findUnique({ where: { rmaCode } })
  if (!rma) throw new ReturnError("not_found", "RMA not found.")
  if (rma.status !== "requested") throw new ReturnError("bad_state", `Cannot approve from status "${rma.status}".`)

  if (rma.type === "exchange") {
    const lines = (rma.items as Array<{ quantity: number; exchangeToVariantId?: string; productId: string | null }>) ?? []
    const now = new Date()
    const expiresAt = new Date(now.getTime() + 14 * 86_400_000)
    await db.$transaction(async (tx) => {
      for (const line of lines) {
        if (!line.exchangeToVariantId || !line.productId) continue
        // Hard stock check inside the transaction; throws if short.
        const variant = await tx.variant.findUnique({ where: { id: line.exchangeToVariantId } })
        const reservedAgg = await tx.stockReservation.aggregate({
          where: { variantId: line.exchangeToVariantId, expiresAt: { gt: now } },
          _sum: { quantity: true },
        })
        const available = (variant?.stock ?? 0) - (reservedAgg._sum.quantity ?? 0)
        if (available < line.quantity) {
          throw new ReturnError("exchange_out_of_stock", `Replacement size ${variant?.value ?? "?"} no longer has stock.`)
        }
        await tx.stockReservation.create({
          data: { kind: "exchange", orderId: rma.orderId, productId: line.productId, variantId: line.exchangeToVariantId, quantity: line.quantity, expiresAt },
        })
      }
      await tx.returnRequest.update({ where: { rmaCode }, data: { status: "approved" } })
    })
  } else {
    await db.returnRequest.update({ where: { rmaCode }, data: { status: "approved" } })
  }

  await sendEmail({
    to: rma.email,
    subject: `Your ${rma.type} ${rma.rmaCode} is approved`,
    html: `<p>Good news — your ${rma.type} <strong>${escapeHtml(rma.rmaCode)}</strong> is approved. ${rma.type === "exchange" ? "Your replacement size is reserved and ships as soon as we receive your original item." : "Ship the item back with the RMA code written on the package."} ${rma.reason === "doesnt-fit" ? "Because this is a fit-related exchange, shipping is free." : ""}</p>`,
    text: `RMA ${rma.rmaCode} approved.`,
  }).catch(() => undefined)
  logger.info("returns.approved", { rmaCode })
}

/** Admin: mark the parcel as received. Restocks returned items. */
export async function markReceived(rmaCode: string) {
  const rma = await db.returnRequest.findUnique({ where: { rmaCode }, include: { order: true } })
  if (!rma) throw new ReturnError("not_found", "RMA not found.")
  if (!["approved", "in_transit"].includes(rma.status)) {
    throw new ReturnError("bad_state", `Cannot mark received from status "${rma.status}".`)
  }
  const lines = (rma.items as Array<{ productId: string | null; quantity: number }>) ?? []
  await db.$transaction(async (tx) => {
    for (const line of lines) {
      if (!line.productId) continue
      await tx.product.update({ where: { id: line.productId }, data: { stock: { increment: line.quantity } } })
    }
    await tx.returnRequest.update({ where: { rmaCode }, data: { status: "received" } })
  })
  logger.info("returns.received", { rmaCode })
}

/** Admin: complete the RMA. Refunds (return) or decrements the reserved replacement (exchange). Records FitOutcomes. */
export async function completeReturn(rmaCode: string) {
  const rma = await db.returnRequest.findUnique({ where: { rmaCode }, include: { order: true } })
  if (!rma) throw new ReturnError("not_found", "RMA not found.")
  if (rma.status !== "received") throw new ReturnError("bad_state", `Cannot complete from status "${rma.status}".`)

  const lines = (rma.items as Array<{ orderItemId: string; productId: string | null; quantity: number; variantLabel: string; exchangeToVariantId?: string }>) ?? []

  if (rma.type === "exchange") {
    // The replacement ships now — decrement physical stock + clear the reservation.
    await db.$transaction(async (tx) => {
      for (const line of lines) {
        if (!line.exchangeToVariantId || !line.productId) continue
        await tx.variant.update({ where: { id: line.exchangeToVariantId }, data: { stock: { decrement: line.quantity } } })
        await tx.product.update({ where: { id: line.productId }, data: { stock: { decrement: line.quantity } } })
        // Consume the oldest matching exchange reservation(s).
        const reservations = await tx.stockReservation.findMany({
          where: { kind: "exchange", orderId: rma.orderId, variantId: line.exchangeToVariantId },
          orderBy: { createdAt: "asc" },
          take: 1,
        })
        if (reservations[0]) await tx.stockReservation.delete({ where: { id: reservations[0].id } })
      }
    })
    // FitOutcome learning: size moved up or down?
    for (const line of lines) {
      if (!line.productId) continue
      let result: string | null = null
      if (line.exchangeToVariantId) {
        const target = await db.variant.findUnique({ where: { id: line.exchangeToVariantId }, select: { value: true } })
        const from = sizeRank(line.variantLabel)
        const to = target ? sizeRank(target.value) : NaN
        if (Number.isFinite(from) && Number.isFinite(to) && from !== to) {
          result = to > from ? "exchanged-up" : "exchanged-down"
        }
      }
      await db.fitOutcome.create({
        data: { orderId: rma.orderId, orderItemId: line.orderItemId, productId: line.productId, size: line.variantLabel || "unknown", result: result ?? "exchanged-down" },
      }).catch(() => undefined)
    }
    await db.returnRequest.update({ where: { rmaCode }, data: { status: "completed" } })
  } else {
    // Return → refund. Stripe path when enabled; otherwise record manual refund (COD/credit) honestly.
    let refunded = false
    if (process.env.STRIPE_SECRET_KEY && rma.order.stripePaymentIntentId) {
      try {
        const Stripe = (await import("stripe")).default
        const stripe = new Stripe(process.env.STRIPE_SECRET_KEY)
        await stripe.refunds.create({
          payment_intent: rma.order.stripePaymentIntentId,
          amount: rma.refundCents,
          metadata: { rmaCode, orderNumber: rma.order.orderNumber },
        })
        refunded = true
      } catch (error) {
        logger.error("returns.stripe_refund_failed", { rmaCode, error: error instanceof Error ? error.message : String(error) })
      }
    }
    await db.returnRequest.update({
      where: { rmaCode },
      data: { status: "refunded", refundMethod: refunded ? "original" : rma.refundMethod },
    })
    // Return-risk learning for fit-related returns.
    if (rma.reason === "doesnt-fit") {
      for (const line of lines) {
        if (!line.productId) continue
        await db.fitOutcome.create({
          data: { orderId: rma.orderId, orderItemId: line.orderItemId, productId: line.productId, size: line.variantLabel || "unknown", result: "returned" },
        }).catch(() => undefined)
      }
    }
    logger.info("returns.refunded", { rmaCode, viaStripe: refunded, refundCents: rma.refundCents })
  }

  await sendEmail({
    to: rma.email,
    subject: rma.type === "exchange" ? `Your replacement for ${rma.rmaCode} is on the way` : `Your refund for ${rma.rmaCode} is processed`,
    html: rma.type === "exchange"
      ? `<p>Your replacement item for <strong>${escapeHtml(rma.rmaCode)}</strong> has shipped. Track it from your account orders page.</p>`
      : `<p>Your refund of <strong>${moneyFromCents(rma.refundCents)}</strong> for <strong>${escapeHtml(rma.rmaCode)}</strong> is on the way to your original payment method.</p>`,
    text: rma.type === "exchange" ? `RMA ${rma.rmaCode} completed.` : `RMA ${rma.rmaCode} refund issued.`,
  }).catch(() => undefined)
}

export async function denyReturn(rmaCode: string, note: string) {
  const rma = await db.returnRequest.findUnique({ where: { rmaCode } })
  if (!rma) throw new ReturnError("not_found", "RMA not found.")
  if (!["requested", "approved"].includes(rma.status)) throw new ReturnError("bad_state", `Cannot deny from status "${rma.status}".`)
  // Release any exchange reservations held for this RMA.
  await db.stockReservation.deleteMany({ where: { kind: "exchange", orderId: rma.orderId } })
  await db.returnRequest.update({ where: { rmaCode }, data: { status: "denied", details: `${rma.details}\n\nDenied: ${note.slice(0, 500)}`.trim() } })
  logger.info("returns.denied", { rmaCode })
}
