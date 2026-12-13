import { NextResponse } from "next/server"

import { AuthError, requireRole } from "@/lib/auth"
import { db } from "@/lib/db"
import { buildOrderWhere, parseOrderFilters } from "@/lib/admin-order-filters"
import { clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { logger } from "@/lib/logger"
import { usdCentsToInrCents } from "@/lib/money"

export const dynamic = "force-dynamic"

const MAX_EXPORT_ROWS = 5_000

/** Quote every cell and neutralise spreadsheet formula injection. */
function csvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value)
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw
  return `"${safe.replaceAll('"', '""')}"`
}

export async function GET(req: Request) {
  const limit = await rateLimit("admin-orders-export", clientIp(req), 10, 60)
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

  const url = new URL(req.url)
  const filters = parseOrderFilters(Object.fromEntries(url.searchParams.entries()))
  const orders = await db.order.findMany({
    where: buildOrderWhere(filters),
    orderBy: { createdAt: "desc" },
    take: MAX_EXPORT_ROWS,
    select: {
      orderNumber: true,
      createdAt: true,
      email: true,
      status: true,
      paymentStatus: true,
      subtotalCents: true,
      discountCents: true,
      shippingCents: true,
      taxCents: true,
      totalCents: true,
      currency: true,
      discountCode: true,
      trackingNumber: true,
      fitGuarantee: true,
    },
  })

  const header = [
    "Order number",
    "Placed (UTC)",
    "Email",
    "Status",
    "Payment status",
    "Subtotal (minor units)",
    "Discount (minor units)",
    "Shipping (minor units)",
    "Tax (minor units)",
    "Total (minor units)",
    "Currency",
    "Discount code",
    "Tracking number",
    "Fit guarantee",
  ]
  const lines = [
    header.map(csvCell).join(","),
    ...orders.map((order) =>
      [
        order.orderNumber,
        order.createdAt.toISOString(),
        order.email,
        order.status,
        order.paymentStatus,
        order.subtotalCents === 0 ? 0 : usdCentsToInrCents(order.subtotalCents),
        order.discountCents === 0 ? 0 : usdCentsToInrCents(order.discountCents),
        order.shippingCents === 0 ? 0 : usdCentsToInrCents(order.shippingCents),
        order.taxCents === 0 ? 0 : usdCentsToInrCents(order.taxCents),
        order.totalCents === 0 ? 0 : usdCentsToInrCents(order.totalCents),
        "INR",
        order.discountCode,
        order.trackingNumber,
        order.fitGuarantee ? "yes" : "no",
      ]
        .map(csvCell)
        .join(","),
    ),
  ]

  logger.info("admin.orders.exported", {
    staffId: staff.id,
    count: orders.length,
    truncated: orders.length === MAX_EXPORT_ROWS,
    filters: { status: filters.status, paymentStatus: filters.paymentStatus, q: filters.q, from: filters.from, to: filters.to },
  })

  return new NextResponse(`\uFEFF${lines.join("\r\n")}\r\n`, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="lakshimi-textiles-orders-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
