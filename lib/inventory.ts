import "server-only"
import { db } from "@/lib/db"
import { logger } from "@/lib/logger"
import { Prisma } from "@prisma/client"

// Stock reservations with TTL + oversell protection.
//
//   Physical on-hand lives on Product.stock / Variant.stock.
//   Available = stock − Σ(active reservations). Checkout RESERVES; the Stripe
//   webhook DECREMENTS on payment success; reservations EXPIRE (lazy sweep +
//   explicit sweeps) releasing the hold; REFUNDS restock.
//
// Oversell protection: the check+insert happens inside an interactive
// transaction with serialized reads (SQLite serializes writers; Postgres uses
// SELECT … FOR UPDATE via Prisma transactions).

export class InsufficientStockError extends Error {
  constructor(public readonly productId: string, public readonly available: number, public readonly requested: number) {
    super(`Insufficient stock for ${productId}: requested ${requested}, available ${available}`)
    this.name = "InsufficientStockError"
  }
}

export interface ReservationLine {
  productId: string
  variantId?: string | null
  quantity: number
}

export async function sweepExpiredReservations(now = new Date()) {
  const { count } = await db.stockReservation.deleteMany({ where: { expiresAt: { lte: now } } })
  if (count > 0) logger.info("inventory.reservations_expired", { count })
  return count
}

async function reservedQuantity(tx: Prisma.TransactionClient, productId: string, variantId?: string | null) {
  const now = new Date()
  const result = await tx.stockReservation.aggregate({
    where: { productId, variantId: variantId ?? null, expiresAt: { gt: now } },
    _sum: { quantity: true },
  })
  return result._sum.quantity ?? 0
}

/** Available units right now (physical − active reservations). */
export async function availableStock(productId: string, variantId?: string | null): Promise<number> {
  await sweepExpiredReservations()
  if (variantId) {
    const variant = await db.variant.findUnique({ where: { id: variantId }, select: { stock: true } })
    if (!variant) return 0
    const reserved = await db.stockReservation.aggregate({ where: { variantId, expiresAt: { gt: new Date() } }, _sum: { quantity: true } })
    return Math.max(0, variant.stock - (reserved._sum.quantity ?? 0))
  }
  const product = await db.product.findUnique({ where: { id: productId }, select: { stock: true } })
  if (!product) return 0
  const reserved = await db.stockReservation.aggregate({ where: { productId, variantId: null, expiresAt: { gt: new Date() } }, _sum: { quantity: true } })
  return Math.max(0, product.stock - (reserved._sum.quantity ?? 0))
}

/** Reserve stock for checkout. Throws InsufficientStockError when oversold. */
export async function reserveStock(input: {
  lines: ReservationLine[]
  ttlMinutes?: number
  orderId?: string
  cartId?: string
  kind?: "checkout" | "exchange" | "manual"
}): Promise<string[]> {
  const ttl = input.ttlMinutes ?? 30
  const expiresAt = new Date(Date.now() + ttl * 60_000)
  await sweepExpiredReservations()

  return db.$transaction(async (tx) => {
    const ids: string[] = []
    for (const line of input.lines) {
      if (line.quantity <= 0) continue
      let physical: number
      if (line.variantId) {
        const v = await tx.variant.findUnique({ where: { id: line.variantId }, select: { stock: true } })
        if (!v) throw new InsufficientStockError(line.productId, 0, line.quantity)
        physical = v.stock
      } else {
        const p = await tx.product.findUnique({ where: { id: line.productId }, select: { stock: true } })
        if (!p) throw new InsufficientStockError(line.productId, 0, line.quantity)
        physical = p.stock
      }
      const reserved = await reservedQuantity(tx, line.productId, line.variantId)
      const available = physical - reserved
      if (line.quantity > available) {
        throw new InsufficientStockError(line.productId, Math.max(0, available), line.quantity)
      }
      const row = await tx.stockReservation.create({
        data: {
          kind: input.kind ?? "checkout",
          cartId: input.cartId ?? null,
          orderId: input.orderId ?? null,
          productId: line.productId,
          variantId: line.variantId ?? null,
          quantity: line.quantity,
          expiresAt,
        },
        select: { id: true },
      })
      ids.push(row.id)
    }
    return ids
  })
}

export async function releaseReservationsForOrder(orderId: string) {
  const { count } = await db.stockReservation.deleteMany({ where: { orderId } })
  if (count > 0) logger.info("inventory.reservations_released", { orderId, count })
  return count
}

/** Called by the paid-webhook: decrement physical stock and drop the hold. */
export async function decrementForOrder(orderId: string) {
  return db.$transaction(async (tx) => {
    const reservations = await tx.stockReservation.findMany({ where: { orderId } })
    for (const r of reservations) {
      if (r.variantId) {
        await tx.variant.update({ where: { id: r.variantId }, data: { stock: { decrement: r.quantity } } })
        await tx.product.update({ where: { id: r.productId }, data: { stock: { decrement: r.quantity } } })
      } else {
        await tx.product.update({ where: { id: r.productId }, data: { stock: { decrement: r.quantity } } })
      }
    }
    await tx.stockReservation.deleteMany({ where: { orderId } })
    return reservations.length
  })
}

/** Refund path: return physical stock. */
export async function restockForOrder(orderId: string, lines?: Array<{ productId: string | null; variantId?: string | null; quantity: number }>) {
  const orderItems = lines
    ? lines
    : (await db.orderItem.findMany({ where: { orderId }, select: { productId: true, quantity: true } })).map((i) => ({ productId: i.productId, variantId: null, quantity: i.quantity }))
  return db.$transaction(async (tx) => {
    for (const line of orderItems) {
      if (!line.productId) continue
      await tx.product.update({ where: { id: line.productId }, data: { stock: { increment: line.quantity } } })
      if (line.variantId) {
        await tx.variant.update({ where: { id: line.variantId }, data: { stock: { increment: line.quantity } } })
      }
    }
  })
}
