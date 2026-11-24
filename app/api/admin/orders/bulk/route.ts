import { randomUUID } from "node:crypto"
import type { Prisma } from "@prisma/client"
import { NextResponse } from "next/server"
import { z } from "zod"

import { AuthError, requireRole } from "@/lib/auth"
import { db } from "@/lib/db"
import { logger } from "@/lib/logger"
import { clientIp, mutationGuard } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"

export const dynamic = "force-dynamic"

/**
 * Bulk transitions are intentionally limited to non-financial statuses.
 * Cancelling/refunding has Stripe + restock side effects and must be done on the
 * individual order page, where those outcomes are surfaced to the operator.
 */
const bulkStatusSchema = z.object({
  orderIds: z.array(z.string().min(1).max(64)).min(1).max(50),
  status: z.enum(["pending", "processing", "shipped", "delivered"]),
})

export async function PATCH(req: Request) {
  const guard = mutationGuard(req)
  if (!guard.ok) {
    return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  }

  const limit = await rateLimit("admin-orders-bulk", clientIp(req), 20, 60)
  if (!limit.allowed) {
    return NextResponse.json({ error: { code: "rate_limited", message: "Too many requests." } }, { status: 429 })
  }

  let staff
  try {
    staff = await requireRole("staff", "admin")
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.code === "not_authenticated" ? 401 : 403 },
      )
    }
    throw error
  }

  const parsed = bulkStatusSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "invalid_input", message: parsed.error.issues[0]?.message ?? "Invalid input." } },
      { status: 400 },
    )
  }

  const ids = [...new Set(parsed.data.orderIds)]
  const status = parsed.data.status

  // One read for all rows, then one transaction — never one query per order.
  const orders = await db.order.findMany({
    where: { id: { in: ids } },
    select: { id: true, orderNumber: true, status: true, notes: true },
  })
  const stamp = new Date().toISOString()

  const updated = await db.$transaction(
    orders.map((order) => {
      const existingNotes = (
        Array.isArray(order.notes) ? (order.notes as unknown as Prisma.InputJsonValue[]) : []
      )
      const auditNote = {
        id: randomUUID(),
        message: `Bulk status change: ${order.status} → ${status}.`,
        author: staff.email,
        date: stamp,
      }
      return db.order.update({
        where: { id: order.id },
        data: {
          status,
          notes: [...existingNotes, auditNote] as Prisma.InputJsonValue,
        },
      })
    }),
  )

  // Structured console audit event; the durable audit note lives on each Order.notes array.
  logger.info("admin.orders.bulk_status_updated", {
    staffId: staff.id,
    staffEmail: staff.email,
    to: status,
    count: updated.length,
    orderIds: ids,
    orderNumbers: orders.map((order) => order.orderNumber),
    at: stamp,
  })

  return NextResponse.json({ ok: true, updated: updated.length, skipped: ids.length - orders.length })
}
