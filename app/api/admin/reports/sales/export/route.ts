import { NextResponse } from "next/server"
import { AuthError, requireRole } from "@/lib/auth"
import { clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { logger } from "@/lib/logger"
import { resolveDateRange } from "@/lib/analytics/timezone"
import { generateSalesReportData, getShopTimezone } from "@/lib/analytics/sales-repository"
import { getAdminSettings } from "@/lib/settings"
import { buildSalesCsv, buildSalesExcel, buildSalesPdf } from "@/lib/analytics/exports"

export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  const limit = await rateLimit("admin-sales-export", clientIp(req), 15, 60)
  if (!limit.allowed) {
    return NextResponse.json({ error: { code: "rate_limited", message: "Too many export requests." } }, { status: 429 })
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
  const sp = url.searchParams
  const format = (sp.get("format") ?? "csv").toLowerCase()
  if (!["csv", "xlsx", "pdf"].includes(format)) {
    return NextResponse.json({ error: { code: "invalid_input", message: "Unsupported export format." } }, { status: 400 })
  }

  const timeZone = await getShopTimezone()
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

  const filters = {
    categoryId: sp.get("categoryId") ?? "all",
    productId: sp.get("productId") ?? "all",
    variant: sp.get("variant") ?? "all",
    orderStatus: sp.get("orderStatus") ?? "all",
    paymentStatus: sp.get("paymentStatus") ?? "all",
  }

  const report = await generateSalesReportData({
    startUtc: resolved.range.startUtc,
    endUtc: resolved.range.endUtc,
    fromDate: resolved.range.fromDate,
    toDate: resolved.range.toDate,
    timeZone,
    filters,
  })

  const filterParts: string[] = []
  if (filters.categoryId !== "all") {
    const cat = report.categories.find((c) => c.id === filters.categoryId)
    filterParts.push(`Category: ${cat?.name ?? filters.categoryId}`)
  }
  if (filters.productId !== "all") {
    const prod = report.products.find((p) => p.id === filters.productId)
    filterParts.push(`Product: ${prod?.name ?? filters.productId}`)
  }
  if (filters.variant !== "all" && filters.variant) filterParts.push(`Variant: ${filters.variant}`)
  if (filters.orderStatus !== "all") filterParts.push(`Order Status: ${filters.orderStatus}`)
  if (filters.paymentStatus !== "all") filterParts.push(`Payment Status: ${filters.paymentStatus}`)

  const adminSettings = await getAdminSettings()
  const meta = {
    shopName: adminSettings.shopName,
    reportTitle: "Custom Sales Report",
    dateRange: `${resolved.range.fromDate} to ${resolved.range.toDate}`,
    generatedAt: new Intl.DateTimeFormat("en-IN", {
      timeZone,
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date()),
    filtersSummary: filterParts.length > 0 ? filterParts.join(" · ") : "All valid sales orders",
    timezone: timeZone,
  }

  const fileStem = `sri-lakshmi-sales-${resolved.range.fromDate}-to-${resolved.range.toDate}`
  logger.info("admin.sales.export", { by: staff.id, format, fromDate: resolved.range.fromDate, toDate: resolved.range.toDate })

  if (format === "csv") {
    const csv = buildSalesCsv(report, meta)
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${fileStem}.csv"`,
        "Cache-Control": "no-store",
      },
    })
  }

  if (format === "xlsx") {
    const buf = await buildSalesExcel(report, meta)
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${fileStem}.xlsx"`,
        "Cache-Control": "no-store",
      },
    })
  }

  const pdfBuf = buildSalesPdf(report, meta)
  return new NextResponse(new Uint8Array(pdfBuf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileStem}.pdf"`,
      "Cache-Control": "no-store",
    },
  })
}
