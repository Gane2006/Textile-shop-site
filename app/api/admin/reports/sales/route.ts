import { NextResponse } from "next/server"
import { AuthError, requireRole } from "@/lib/auth"
import { clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { isValidDateKey, resolveDateRange } from "@/lib/analytics/timezone"
import {
  generateSalesReportData,
  getOrdersForShopDate,
  getShopTimezone,
} from "@/lib/analytics/sales-repository"

export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  const limit = await rateLimit("admin-sales-report", clientIp(req), 60, 60)
  if (!limit.allowed) {
    return NextResponse.json({ error: { code: "rate_limited", message: "Too many requests." } }, { status: 429 })
  }

  try {
    await requireRole("staff", "admin")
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
  const sp = url.searchParams
  const timeZone = await getShopTimezone()

  const inspectDate = sp.get("date")
  if (inspectDate) {
    if (!isValidDateKey(inspectDate)) {
      return NextResponse.json(
        { error: { code: "invalid_input", message: "Invalid date parameter (expected YYYY-MM-DD)." } },
        { status: 400 },
      )
    }
    const orders = await getOrdersForShopDate({
      dateKey: inspectDate,
      timeZone,
      filters: {
        categoryId: sp.get("categoryId") ?? undefined,
        productId: sp.get("productId") ?? undefined,
        orderStatus: sp.get("orderStatus") ?? undefined,
        paymentStatus: sp.get("paymentStatus") ?? undefined,
      },
    })
    return NextResponse.json({ date: inspectDate, timeZone, orders })
  }

  const resolved = resolveDateRange({
    preset: sp.get("preset"),
    from: sp.get("from"),
    to: sp.get("to"),
    year: sp.get("year"),
    timeZone,
  })
  if (!resolved.ok) {
    return NextResponse.json({ error: { code: "invalid_input", message: resolved.error } }, { status: 400 })
  }

  const data = await generateSalesReportData({
    startUtc: resolved.range.startUtc,
    endUtc: resolved.range.endUtc,
    fromDate: resolved.range.fromDate,
    toDate: resolved.range.toDate,
    timeZone,
    filters: {
      categoryId: sp.get("categoryId") ?? undefined,
      productId: sp.get("productId") ?? undefined,
      variant: sp.get("variant") ?? undefined,
      orderStatus: sp.get("orderStatus") ?? undefined,
      paymentStatus: sp.get("paymentStatus") ?? undefined,
    },
  })

  return NextResponse.json({
    range: {
      preset: resolved.range.preset,
      fromDate: resolved.range.fromDate,
      toDate: resolved.range.toDate,
      timezone: resolved.range.timezone,
    },
    ...data,
  })
}
