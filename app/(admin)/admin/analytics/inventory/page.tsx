import { AdminPage } from "@/components/admin/admin-page"
import { InventoryAnalyticsClient } from "@/components/admin/inventory-analytics-client"
import { resolveDateRange } from "@/lib/analytics/timezone"
import { generateInventoryAnalyticsData, getShopTimezone } from "@/lib/analytics/sales-repository"

export const dynamic = "force-dynamic"

export default async function AdminInventoryAnalyticsPage() {
  const timeZone = await getShopTimezone()
  const resolved = resolveDateRange({ preset: "30d", timeZone })
  if (!resolved.ok) {
    throw new Error(resolved.error)
  }

  const initialData = await generateInventoryAnalyticsData({
    startUtc: resolved.range.startUtc,
    endUtc: resolved.range.endUtc,
    timeZone,
    slowMovingDays: 30,
    lowVelocityRatio: 0.1,
  })

  return (
    <AdminPage
      eyebrow="Analytics"
      title="Inventory Analytics"
      description="Identify highest-selling products, unsold stock by variant, slow-moving inventory, and stock risks."
    >
      <InventoryAnalyticsClient
        initialData={{
          range: {
            preset: resolved.range.preset,
            fromDate: resolved.range.fromDate,
            toDate: resolved.range.toDate,
            timezone: timeZone,
          },
          slowMovingDays: 30,
          lowVelocityRatio: 0.1,
          monthFilter: null,
          ...initialData,
        }}
      />
    </AdminPage>
  )
}
