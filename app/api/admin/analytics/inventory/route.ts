import { NextResponse } from "next/server"
import { AuthError, requireRole } from "@/lib/auth"
import { clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { resolveDateRange } from "@/lib/analytics/timezone"
import { generateInventoryAnalyticsData, getShopTimezone } from "@/lib/analytics/sales-repository"

export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  const limit = await rateLimit("admin-inventory-analytics", clientIp(req), 60, 60)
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

  const resolved = resolveDateRange({
    preset: sp.get("preset") ?? "30d",
    from: sp.get("from"),
    to: sp.get("to"),
    year: sp.get("year"),
    timeZone,
  })
  if (!resolved.ok) {
    return NextResponse.json({ error: { code: "invalid_input", message: resolved.error } }, { status: 400 })
  }

  const slowDaysRaw = Number.parseInt(sp.get("slowDays") ?? "30", 10)
  const slowMovingDays = Number.isFinite(slowDaysRaw) && slowDaysRaw >= 1 && slowDaysRaw <= 365 ? slowDaysRaw : 30

  const velocityRaw = Number.parseFloat(sp.get("lowVelocityRatio") ?? "0.1")
  const lowVelocityRatio = Number.isFinite(velocityRaw) && velocityRaw >= 0 && velocityRaw <= 1 ? velocityRaw : 0.1

  const monthFilter = sp.get("month") ?? undefined

  const data = await generateInventoryAnalyticsData({
    startUtc: resolved.range.startUtc,
    endUtc: resolved.range.endUtc,
    timeZone,
    slowMovingDays,
    lowVelocityRatio,
    categoryId: sp.get("categoryId") ?? undefined,
    productId: sp.get("productId") ?? undefined,
    monthFilter,
  })

  return NextResponse.json({
    range: {
      preset: resolved.range.preset,
      fromDate: resolved.range.fromDate,
      toDate: resolved.range.toDate,
      timezone: timeZone,
    },
    slowMovingDays,
    lowVelocityRatio,
    monthFilter: monthFilter ?? null,
    ...data,
  })
}
