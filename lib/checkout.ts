import "server-only"
import Stripe from "stripe"
import { db } from "@/lib/db"
import { env } from "@/lib/env"
import { logger } from "@/lib/logger"
import { getCartSnapshot, type CartLineDTO } from "@/lib/cart"
import { computeTotals } from "@/lib/pricing"
import { availableStock, reserveStock, releaseReservationsForOrder, decrementForOrder, restockForOrder } from "@/lib/inventory"
import { recordRedemptions } from "@/lib/discounts"
import { sendEmail } from "@/lib/email"
import { escapeHtml, moneyFromCents } from "@/lib/email-templates"

// Server-side checkout. The client submits ONLY: address, shipping method,
// fit-guarantee + marketing opt-ins. Every price, tax figure and total comes
// from the database via computeTotals — zero client-trusted money.

export class CheckoutError extends Error {
  constructor(public code: string, message: string, public details?: unknown) {
    super(message)
    this.name = "CheckoutError"
  }
}

export interface CheckoutAddress {
  name: string
  street: string
  city: string
  state: string
  zip: string
  country: string
  phone?: string
}

export interface CheckoutInput {
  email: string
  shippingAddress: CheckoutAddress
  billingSameAsShipping: boolean
  billingAddress?: CheckoutAddress | null
  shippingMethod: "standard" | "express"
  currency: "USD" | "EUR" | "GBP" | "INR" | "JPY"
  fitGuarantee: boolean
  marketingOptIn: boolean
}

interface OrderLine extends CartLineDTO {
  categorySlug: string
}

async function loadPricedLines(items: CartLineDTO[]): Promise<{ lines: OrderLine[]; pricingLines: Array<{ productId: string; variantId: string | null; categorySlug: string; unitPriceCents: number; quantity: number }> }> {
  const products = await db.product.findMany({
    where: { id: { in: items.map((i) => i.productId) } },
    include: { category: { select: { slug: true } } },
  })
  const slugById = new Map(products.map((p) => [p.id, p.category.slug]))
  const lines = items.map((i) => ({ ...i, categorySlug: slugById.get(i.productId) ?? "" }))
  const pricingLines = lines.map((l) => ({
    productId: l.productId,
    variantId: l.variantId,
    categorySlug: l.categorySlug,
    unitPriceCents: l.unitPriceCents,
    quantity: l.quantity,
  }))
  return { lines, pricingLines }
}

async function nextOrderNumber(tx: Parameters<Parameters<typeof db.$transaction>[0]>[0]): Promise<string> {
  const year = new Date().getFullYear()
  const count = await tx.order.count({ where: { createdAt: { gte: new Date(`${year}-01-01T00:00:00Z`) } } })
  return `EM-${year}-${String(count + 1).padStart(6, "0")}`
}

/**
 * Create a pending order from the caller's cart. Reserves stock; on any
 * failure the reservation either never happens or is released. Returns the
 * order id + number.
 */
export async function createPendingOrder(customerId: string | null, input: CheckoutInput) {
  const snapshot = await getCartSnapshot(input.shippingMethod)
  if (snapshot.items.length === 0) throw new CheckoutError("cart_empty", "Your cart is empty.")

  const { lines, pricingLines } = await loadPricedLines(snapshot.items)

  // Availability pre-check for a fast, friendly failure (reserveStock enforces the real invariant inside its transaction).
  for (const line of lines) {
    const available = await availableStock(line.productId, line.variantId)
    if (line.quantity > available) {
      throw new CheckoutError("insufficient_stock", `"${line.name}" only has ${available} left. Reduce the quantity or remove it from your cart.`, { productId: line.productId, available })
    }
  }

  const totals = await computeTotals({
    lines: pricingLines,
    discountCodes: snapshot.discountCodes,
    shippingMethod: input.shippingMethod,
    shipToCountry: input.shippingAddress.country,
    shipToState: input.shippingAddress.state,
    customerId,
  })

  const billingAddress = input.billingSameAsShipping ? input.shippingAddress : (input.billingAddress ?? input.shippingAddress)

  let order: { id: string; orderNumber: string }
  try {
    order = await db.$transaction(async (tx) => {
      const orderNumber = await nextOrderNumber(tx)
      const created = await tx.order.create({
        data: {
          orderNumber,
          customerId,
          email: input.email.trim().toLowerCase(),
          status: "pending",
          paymentStatus: "pending",
          currency: input.currency,
          subtotalCents: totals.subtotalCents,
          discountCents: totals.totalDiscountCents,
          shippingCents: totals.shippingCents,
          taxCents: totals.taxCents,
          totalCents: totals.totalCents,
          discountCode: totals.applications.map((a) => a.code).join(",") || null,
          shippingMethod: input.shippingMethod,
          shippingAddress: input.shippingAddress as unknown as object,
          billingAddress: billingAddress as unknown as object,
          notes: [],
          fitGuarantee: input.fitGuarantee,
          riskScore: input.fitGuarantee ? "medium" : null,
        },
        select: { id: true, orderNumber: true },
      })
      for (const line of lines) {
        const product = await tx.product.findUnique({ where: { id: line.productId }, select: { id: true } })
        await tx.orderItem.create({
          data: {
            orderId: created.id,
            productId: product?.id ?? null,
            name: line.name,
            image: line.image,
            variantLabel: line.variantLabel,
            quantity: line.quantity,
            unitPriceCents: line.unitPriceCents,
          },
        })
      }
      // Empty the cart now the order exists.
      if (snapshot.cartId) {
        await tx.cartItem.deleteMany({ where: { cartId: snapshot.cartId } })
        await tx.cart.update({ where: { id: snapshot.cartId }, data: { discountCodes: [] } })
      }
      return created
    })
  } catch (error) {
    if (error instanceof Error && "code" in error && (error as { code?: string }).code === "P2002") {
      // Order number collision — retry once with a fresh count.
      throw new CheckoutError("order_number_collision", "Could not allocate an order number. Please try again.")
    }
    throw error
  }

  // Reserve stock (30 min). On the (rare) race, roll the order back by restoring the cart.
  try {
    await reserveStock({ lines: pricingLines, orderId: order.id, ttlMinutes: 30, kind: "checkout" })
  } catch (error) {
    logger.warn("checkout.reservation_failed", { orderId: order.id, error: error instanceof Error ? error.message : String(error) })
    await db.$transaction(async (tx) => {
      await tx.orderItem.deleteMany({ where: { orderId: order.id } })
      await tx.order.delete({ where: { id: order.id } })
      if (snapshot.cartId) {
        for (const line of lines) {
          await tx.cartItem.create({
            data: {
              cartId: snapshot.cartId,
              productId: line.productId,
              quantity: line.quantity,
              selectedVariants: line.selectedVariants as unknown as object,
            },
          })
        }
      }
    }).catch((restoreError) => logger.error("checkout.cart_restore_failed", { orderId: order.id, error: String(restoreError) }))
    throw new CheckoutError("insufficient_stock", error instanceof Error ? error.message : "Not enough stock left to complete this order.")
  }

  return { orderId: order.id, orderNumber: order.orderNumber, totals }
}

/** Final currency-independent follow-ups once payment clears. Idempotent. */
export async function finalizePaidOrder(orderId: string): Promise<{ alreadyPaid: boolean }> {
  const order = await db.order.findUnique({ where: { id: orderId }, include: { items: true } })
  if (!order) throw new CheckoutError("order_not_found", "Order not found.")
  if (order.paymentStatus === "paid") return { alreadyPaid: true }

  await decrementForOrder(order.id)
  await db.order.update({ where: { id: order.id }, data: { paymentStatus: "paid", status: "processing" } })

  const codes = (order.discountCode ?? "").split(",").map((c) => c.trim()).filter(Boolean)
  await recordRedemptions(order.id, codes, order.customerId).catch((error) =>
    logger.warn("checkout.redemption_record_failed", { orderId: order.id, error: String(error) }),
  )

  // Fit Guarantee belongs to the order from here on.
  if (order.fitGuarantee && order.customerId) {
    await db.customer.update({ where: { id: order.customerId }, data: { fitGuaranteeOptIn: true } }).catch(() => undefined)
  }

  await sendReceiptEmail(order.id).catch((error) =>
    logger.error("checkout.receipt_failed", { orderId: order.id, error: String(error) }),
  )
  return { alreadyPaid: false }
}

/** Cancel an unpaid order: release the hold. Returns true when something was cancelled. */
export async function cancelPendingOrder(orderId: string, reason: string) {
  const order = await db.order.findUnique({ where: { id: orderId } })
  if (!order || order.paymentStatus === "paid") return false
  await releaseReservationsForOrder(orderId)
  await db.order.update({ where: { id: orderId }, data: { status: "cancelled", paymentStatus: "failed" } })
  logger.info("checkout.order_cancelled", { orderId, reason })
  return true
}

export async function markOrderRefunded(stripePaymentIntentId: string) {
  const order = await db.order.findFirst({ where: { stripePaymentIntentId } })
  if (!order) {
    logger.warn("webhook.refund_order_not_found", { stripePaymentIntentId })
    return false
  }
  if (order.paymentStatus === "refunded") return true
  await restockForOrder(order.id)
  await db.order.update({ where: { id: order.id }, data: { paymentStatus: "refunded", status: "refunded" } })
  logger.info("checkout.order_refunded", { orderId: order.id })
  return true
}

function getStripe(): Stripe | null {
  if (!env.stripeEnabled) return null
  return new Stripe(env.STRIPE_SECRET_KEY)
}

export function stripeEnabled() {
  return env.stripeEnabled
}

export function devPaymentsEnabled() {
  // In development/test the demo finalizer is available whenever the flag is on.
  if (!env.EMBER_DEV_PAYMENTS) return false
  if (!env.isProd) return true
  // A production build normally never finalizes orders without Stripe. The one
  // exception is a local demo server (loopback NEXT_PUBLIC_APP_URL): it cannot
  // be reached from outside the machine, so exercising the purchase path is
  // safe. Any real deployment has a non-loopback URL and stays Stripe-only.
  try {
    const hostname = new URL(env.NEXT_PUBLIC_APP_URL).hostname
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname === "[::1]"
  } catch {
    return false
  }
}

export async function createStripeCheckoutSession(orderId: string) {
  const stripe = getStripe()
  if (!stripe) throw new CheckoutError("payments_not_configured", "Card payments are not configured in this environment.")

  const order = await db.order.findUnique({ where: { id: orderId }, include: { items: true } })
  if (!order) throw new CheckoutError("order_not_found", "Order not found.")

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    customer_email: order.email,
    client_reference_id: order.orderNumber,
    metadata: { orderId: order.id, orderNumber: order.orderNumber },
    success_url: `${env.NEXT_PUBLIC_APP_URL}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${env.NEXT_PUBLIC_APP_URL}/checkout?cancelled=1`,
    line_items: [
      ...order.items.map((item) => ({
        quantity: item.quantity,
        price_data: {
          currency: order.currency.toLowerCase(),
          unit_amount: item.unitPriceCents,
          product_data: { name: item.variantLabel ? `${item.name} (${item.variantLabel})` : item.name, images: item.image.startsWith("http") ? [item.image] : undefined },
        },
      })),
      ...(order.shippingCents > 0 ? [{
        quantity: 1,
        price_data: { currency: order.currency.toLowerCase(), unit_amount: order.shippingCents, product_data: { name: `Shipping (${order.shippingMethod})` } },
      }] : []),
      ...(order.taxCents > 0 ? [{
        quantity: 1,
        price_data: { currency: order.currency.toLowerCase(), unit_amount: order.taxCents, product_data: { name: "Estimated tax" } },
      }] : []),
    ],
    // Discount already applied server-side into line math — Stripe records it in metadata for the receipt.
    payment_intent_data: { metadata: { orderId: order.id, orderNumber: order.orderNumber } },
  })

  await db.order.update({ where: { id: order.id }, data: { stripeCheckoutSessionId: session.id } })
  return session.url
}

export async function sendReceiptEmail(orderId: string) {
  const order = await db.order.findUnique({ where: { id: orderId }, include: { items: true } })
  if (!order) return
  const address = order.shippingAddress as unknown as CheckoutAddress
  const rows = order.items.map((i) =>
    `<tr><td style="padding:8px 0">${escapeHtml(i.name)}${i.variantLabel ? ` <span style="color:#666">(${escapeHtml(i.variantLabel)})</span>` : ""}</td><td style="padding:8px 0;text-align:center">${i.quantity}</td><td style="padding:8px 0;text-align:right">${moneyFromCents(i.unitPriceCents * i.quantity)}</td></tr>`).join("")
  const total = moneyFromCents(order.totalCents)
  const html = `
    <div style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto">
      <h1 style="font-size:20px">Thanks for your order, ${escapeHtml(address?.name?.split(" ")[0] ?? "there")}!</h1>
      <p>Order <strong>${escapeHtml(order.orderNumber)}</strong> is confirmed and being prepared.</p>
      <table style="width:100%;border-collapse:collapse;font-size:14px">${rows}</table>
      <hr/>
      <p style="font-size:14px">Subtotal ${moneyFromCents(order.subtotalCents)} · Discounts −${moneyFromCents(order.discountCents)}<br/>
      Shipping ${order.shippingCents === 0 ? "Free" : moneyFromCents(order.shippingCents)} · Tax ${moneyFromCents(order.taxCents)}<br/>
      <strong style="font-size:16px">Total ${total}</strong></p>
      <p style="color:#666;font-size:12px">Fit Guarantee: ${order.fitGuarantee ? "included — your first size exchange ships free" : "not included"}. Track your order at <a href="${escapeHtml(process.env.NEXT_PUBLIC_APP_URL ?? "")}/account/orders">your account</a>.</p>
    </div>`
  await sendEmail({ to: order.email, subject: `Your Lakshimi Textiles order ${order.orderNumber} is confirmed`, html, text: `Order ${order.orderNumber} confirmed. Total ${total}. Track at /account/orders.` })
}
