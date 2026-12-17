import { AdminPage } from "@/components/admin/admin-page"
import { SalesReportsClient } from "@/components/admin/sales-reports-client"
import { resolveDateRange } from "@/lib/analytics/timezone"
import { generateSalesReportData, getShopTimezone } from "@/lib/analytics/sales-repository"

export const dynamic = "force-dynamic"

export default async function AdminSalesReportsPage() {
  const timeZone = await getShopTimezone()
  const resolved = resolveDateRange({ preset: "30d", timeZone })
  if (!resolved.ok) {
    throw new Error(resolved.error)
  }

  const initialReport = await generateSalesReportData({
    startUtc: resolved.range.startUtc,
    endUtc: resolved.range.endUtc,
    fromDate: resolved.range.fromDate,
    toDate: resolved.range.toDate,
    timeZone,
    filters: {},
  })

  return (
    <AdminPage
      eyebrow="Analytics"
      title="Sales Reports"
      description="Custom date-wise, month-wise, category-wise, and product-wise sales reports in INR (₹) with CSV, Excel, and PDF export."
    >
      <SalesReportsClient
        initialData={{
          range: {
            preset: resolved.range.preset,
            fromDate: resolved.range.fromDate,
            toDate: resolved.range.toDate,
            timezone: resolved.range.timezone,
          },
          ...initialReport,
        }}
      />
    </AdminPage>
  )
}
