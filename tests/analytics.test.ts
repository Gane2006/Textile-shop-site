import { describe, expect, it } from "vitest"
import { resolveDateRange, toShopDateKey } from "@/lib/analytics/timezone"
import { computeSalesReport, isValidSalesOrder, type AnalyticsOrder } from "@/lib/analytics/sales-calc"
import { computeInventoryAnalytics } from "@/lib/analytics/inventory-calc"
import { buildSalesCsv, buildSalesExcel, buildSalesPdf } from "@/lib/analytics/exports"

const categories = [
  { id: "cat-women", name: "Women", slug: "women" },
  { id: "cat-men", name: "Men", slug: "men" },
]

const products = [
  {
    id: "prod-saree",
    name: "Kanchipuram Silk Saree",
    sku: "SLT-SAR-01",
    categoryId: "cat-women",
    categoryName: "Women",
    categorySlug: "women",
    stock: 15,
    status: "active",
  },
  {
    id: "prod-shirt",
    name: "Linen Kurta",
    sku: "SLT-MEN-01",
    categoryId: "cat-men",
    categoryName: "Men",
    categorySlug: "men",
    stock: 20,
    status: "active",
  },
  {
    id: "prod-unsold",
    name: "Banarasi Dupatta",
    sku: "SLT-WOM-02",
    categoryId: "cat-women",
    categoryName: "Women",
    categorySlug: "women",
    stock: 12,
    status: "active",
  },
]

const sampleOrders: AnalyticsOrder[] = [
  {
    id: "ord-1",
    orderNumber: "EM-2026-0001",
    status: "delivered",
    paymentStatus: "paid",
    subtotalCents: 10_000,
    discountCents: 1_000,
    shippingCents: 0,
    taxCents: 0,
    totalCents: 9_000,
    paymentMethod: "Stripe Card",
    // 2026-12-10 19:00 UTC -> 2026-12-11 00:30 IST
    createdAt: new Date("2026-12-10T19:00:00.000Z"),
    refundedCents: 0,
    items: [
      {
        id: "item-1",
        productId: "prod-saree",
        productName: "Kanchipuram Silk Saree",
        sku: "SLT-SAR-01",
        categoryId: "cat-women",
        categoryName: "Women",
        categorySlug: "women",
        variantLabel: "Red · Free Size",
        quantity: 2,
        unitPriceCents: 5_000,
      },
    ],
  },
  {
    id: "ord-2",
    orderNumber: "EM-2026-0002",
    status: "processing",
    paymentStatus: "partially_refunded",
    subtotalCents: 4_000,
    discountCents: 0,
    shippingCents: 0,
    taxCents: 0,
    totalCents: 4_000,
    paymentMethod: "Stripe Card",
    createdAt: new Date("2026-12-11T10:00:00.000Z"),
    refundedCents: 1_500,
    items: [
      {
        id: "item-2",
        productId: "prod-shirt",
        productName: "Linen Kurta",
        sku: "SLT-MEN-01",
        categoryId: "cat-men",
        categoryName: "Men",
        categorySlug: "men",
        variantLabel: "L · Ivory",
        quantity: 1,
        unitPriceCents: 4_000,
      },
    ],
  },
  {
    id: "ord-cancelled",
    orderNumber: "EM-2026-0003",
    status: "cancelled",
    paymentStatus: "failed",
    subtotalCents: 8_000,
    discountCents: 0,
    shippingCents: 0,
    taxCents: 0,
    totalCents: 8_000,
    paymentMethod: "Stripe Card",
    createdAt: new Date("2026-12-11T11:00:00.000Z"),
    refundedCents: 0,
    items: [
      {
        id: "item-3",
        productId: "prod-unsold",
        productName: "Banarasi Dupatta",
        sku: "SLT-WOM-02",
        categoryId: "cat-women",
        categoryName: "Women",
        categorySlug: "women",
        variantLabel: "Gold",
        quantity: 2,
        unitPriceCents: 4_000,
      },
    ],
  },
]

describe("Analytics Timezone & Date Range", () => {
  it("converts UTC timestamp near midnight into IST date key", () => {
    const dt = new Date("2026-12-10T19:00:00.000Z")
    expect(toShopDateKey(dt, "Asia/Kolkata")).toBe("2026-12-11")
  })

  it("rejects reversed or invalid custom date ranges", () => {
    const reversed = resolveDateRange({ preset: "custom", from: "2026-12-15", to: "2026-12-10" })
    expect(reversed.ok).toBe(false)

    const invalid = resolveDateRange({ preset: "custom", from: "2026-02-30", to: "2026-03-01" })
    expect(invalid.ok).toBe(false)
  })

  it("resolves preset ranges cleanly", () => {
    const now = new Date("2026-12-14T12:00:00.000Z")
    const r = resolveDateRange({ preset: "7d", now, timeZone: "Asia/Kolkata" })
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.range.fromDate).toBe("2026-12-08")
      expect(r.range.toDate).toBe("2026-12-14")
    }
  })
})

describe("Sales Report Calculations", () => {
  it("excludes cancelled and unpaid orders and handles partial refunds", () => {
    const valid = sampleOrders.filter(isValidSalesOrder)
    expect(valid).toHaveLength(2)

    const report = computeSalesReport({
      orders: valid,
      categories,
      products,
      timeZone: "Asia/Kolkata",
    })

    expect(report.summary.totalOrders).toBe(2)
    expect(report.summary.unitsSold).toBe(3)
    expect(report.summary.grossSalesCents).toBe(14_000)
    expect(report.summary.discountsCents).toBe(1_000)
    expect(report.summary.refundsCents).toBe(1_500)
    expect(report.summary.netSalesCents).toBe(11_500)

    expect(report.dateWise).toHaveLength(1)
    expect(report.dateWise[0]!.date).toBe("2026-12-11")
    expect(report.monthWise).toHaveLength(1)
    expect(report.monthWise[0]!.month).toBe("2026-12")
    expect(report.monthWise[0]!.topProduct).toBe("Kanchipuram Silk Saree")
  })

  it("computes category-wise shares and product-wise metrics", () => {
    const valid = sampleOrders.filter(isValidSalesOrder)
    const report = computeSalesReport({ orders: valid, categories, products })

    const women = report.categoryWise.find((c) => c.categoryId === "cat-women")
    const men = report.categoryWise.find((c) => c.categoryId === "cat-men")
    expect(women?.unitsSold).toBe(2)
    expect(women?.netSalesCents).toBe(9_000)
    expect(men?.netSalesCents).toBe(2_500)
    expect((women?.sharePct ?? 0) + (men?.sharePct ?? 0)).toBeCloseTo(100, 0)

    const unsoldProd = report.productWise.find((p) => p.productId === "prod-unsold")
    expect(unsoldProd?.unitsSold).toBe(0)
    expect(unsoldProd?.lastSaleDate).toBeNull()
  })
})

describe("Inventory Analytics & Exports", () => {
  it("detects unsold stock by stockCells, slow-moving items, and respects null costPriceCents", () => {
    const valid = sampleOrders.filter(isValidSalesOrder)
    const inv = computeInventoryAnalytics({
      products: [
        {
          id: "prod-saree",
          name: "Kanchipuram Silk Saree",
          slug: "kanchipuram-silk-saree",
          sku: "SLT-SAR-01",
          image: "/hero-slide-1.jpg",
          categoryId: "cat-women",
          categoryName: "Women",
          categorySlug: "women",
          status: "active",
          stock: 15,
          priceCents: 5_000,
          salePriceCents: null,
          costPriceCents: 3_000,
          createdAt: new Date("2026-01-01T00:00:00Z"),
          variants: [],
          stockCells: [],
        },
        {
          id: "prod-unsold",
          name: "Banarasi Dupatta",
          slug: "banarasi-dupatta",
          sku: "SLT-WOM-02",
          image: "/hero-slide-2.jpg",
          categoryId: "cat-women",
          categoryName: "Women",
          categorySlug: "women",
          status: "active",
          stock: 12,
          priceCents: 4_000,
          salePriceCents: null,
          costPriceCents: null,
          createdAt: new Date("2026-01-01T00:00:00Z"),
          variants: [],
          stockCells: [
            { id: "cell-1", color: "Gold", size: "Free", stock: 7 },
            { id: "cell-2", color: "Maroon", size: "Free", stock: 5 },
          ],
        },
      ],
      categories,
      periodOrders: valid,
      allTimeLastSaleByProduct: new Map([["prod-saree", new Date("2026-12-11T10:00:00Z")]]),
      now: new Date("2026-12-14T10:00:00Z"),
      slowMovingDays: 30,
    })

    expect(inv.unsoldStock).toHaveLength(2)
    expect(inv.unsoldStock[0]!.unitCostCents).toBeNull()
    expect(inv.unsoldStock[0]!.stockCostValueCents).toBeNull()
    expect(inv.summary.totalConfiguredCostValueCents).toBe(45_000) // only prod-saree has cost
    expect(inv.topByUnits[0]!.productId).toBe("prod-saree")
  })

  it("generates CSV, XLSX, and PDF buffers cleanly", async () => {
    const valid = sampleOrders.filter(isValidSalesOrder)
    const report = computeSalesReport({ orders: valid, categories, products })
    const meta = {
      shopName: "Sri Lakshmi Textiles",
      reportTitle: "Custom Sales Report",
      dateRange: "2026-12-01 to 2026-12-14",
      generatedAt: "14 Dec 2026",
      filtersSummary: "All valid sales orders",
      timezone: "Asia/Kolkata",
    }

    const csv = buildSalesCsv(report, meta)
    expect(csv).toContain("Sri Lakshmi Textiles")
    expect(csv).toContain("Kanchipuram Silk Saree")

    const xlsx = await buildSalesExcel(report, meta)
    expect(xlsx.byteLength).toBeGreaterThan(1000)

    const pdf = buildSalesPdf(report, meta)
    expect(pdf.subarray(0, 4).toString("utf8")).toBe("%PDF")
  })
})
