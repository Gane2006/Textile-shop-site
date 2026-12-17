import { toShopDateKey, DEFAULT_SHOP_TIMEZONE } from "./timezone"
import type { AnalyticsOrder, CategorySummary } from "./sales-calc"

export interface InventoryVariantItem {
  id: string
  type: string
  value: string
  sku: string
  stock: number
}

export interface InventoryStockCell {
  id: string
  color: string
  size: string
  stock: number
}

export interface InventoryProductRecord {
  id: string
  name: string
  slug: string
  sku: string
  image: string
  categoryId: string
  categoryName: string
  categorySlug: string
  status: string
  stock: number
  priceCents: number
  salePriceCents: number | null
  costPriceCents: number | null
  createdAt: Date
  variants: InventoryVariantItem[]
  stockCells: InventoryStockCell[]
}

export type StockRiskType =
  | "out_of_stock"
  | "low_stock"
  | "available_no_sales"
  | "slow_moving"
  | "high_stock_low_sales"
  | "healthy"

export interface HighestSellingProductRow {
  productId: string
  name: string
  slug: string
  sku: string
  image: string
  categoryName: string
  unitsSold: number
  revenueCents: number
  currentStock: number
  lastSaleDate: string | null
}

export interface HighestSellingCategoryRow {
  categoryId: string
  categoryName: string
  unitsSold: number
  revenueCents: number
  activeProductCount: number
  topProduct: string
  sharePct: number
}

export interface UnsoldStockRow {
  productId: string
  name: string
  slug: string
  sku: string
  image: string
  categoryName: string
  size: string
  color: string
  currentStock: number
  unitCostCents: number | null
  stockCostValueCents: number | null
  lastSaleDate: string | null
  daysSinceLastSale: number | null
  stockStatus: string
  risks: StockRiskType[]
  suggestions: string[]
}

export interface SlowMovingProductRow {
  productId: string
  name: string
  slug: string
  sku: string
  image: string
  categoryName: string
  currentStock: number
  unitsSoldInPeriod: number
  revenueCentsInPeriod: number
  sellThroughRatio: number
  lastSaleDate: string | null
  daysSinceLastSale: number | null
  unitCostCents: number | null
  stockCostValueCents: number | null
  risks: StockRiskType[]
  suggestions: string[]
}

const DAY_MS = 86_400_000

function buildSuggestions(params: {
  stock: number
  unitsSold: number
  daysSinceLastSale: number | null
  hasMultipleSizes: boolean
  hasLowStockVariant: boolean
}): string[] {
  const suggestions: string[] = []
  if (params.unitsSold === 0 && params.stock > 0) {
    suggestions.push("Review product pricing or bundle with top sellers.")
    suggestions.push("Consider a targeted promotional offer.")
    suggestions.push("Check product photographs and description quality.")
  } else if (params.daysSinceLastSale !== null && params.daysSinceLastSale >= 60) {
    suggestions.push("Consider a seasonal discount to clear ageing stock.")
  }
  if (params.hasMultipleSizes) {
    suggestions.push("Review size and colour demand across variants.")
  }
  if (params.hasLowStockVariant) {
    suggestions.push("Consider restocking high-demand variants that are running low.")
  }
  return suggestions.slice(0, 3)
}

export function computeInventoryAnalytics(params: {
  products: InventoryProductRecord[]
  categories: CategorySummary[]
  periodOrders: AnalyticsOrder[]
  allTimeLastSaleByProduct: Map<string, Date>
  now?: Date
  slowMovingDays?: number
  lowVelocityRatio?: number
  categoryId?: string
  productId?: string
  timeZone?: string
  hasHistoricalSnapshots?: boolean
}) {
  const now = params.now ?? new Date()
  const tz = params.timeZone ?? DEFAULT_SHOP_TIMEZONE
  const slowDays = params.slowMovingDays ?? 30
  const lowVelocityRatio = params.lowVelocityRatio ?? 0.1
  const fCat = params.categoryId && params.categoryId !== "all" ? params.categoryId : null
  const fProd = params.productId && params.productId !== "all" ? params.productId : null

  // Aggregate sales within the selected period
  const periodProductSales = new Map<string, { units: number; revenueCents: number; lastSaleAt: Date | null }>()
  const periodCategorySales = new Map<
    string,
    { units: number; revenueCents: number; productRev: Map<string, { name: string; rev: number }> }
  >()

  for (const order of params.periodOrders) {
    for (const item of order.items) {
      if (fCat && item.categoryId !== fCat) continue
      if (fProd && item.productId !== fProd) continue

      if (item.productId) {
        const pEntry = periodProductSales.get(item.productId) ?? {
          units: 0,
          revenueCents: 0,
          lastSaleAt: null,
        }
        pEntry.units += item.quantity
        pEntry.revenueCents += item.unitPriceCents * item.quantity
        if (!pEntry.lastSaleAt || order.createdAt > pEntry.lastSaleAt) {
          pEntry.lastSaleAt = order.createdAt
        }
        periodProductSales.set(item.productId, pEntry)
      }

      if (item.categoryId) {
        const cEntry = periodCategorySales.get(item.categoryId) ?? {
          units: 0,
          revenueCents: 0,
          productRev: new Map(),
        }
        const rev = item.unitPriceCents * item.quantity
        cEntry.units += item.quantity
        cEntry.revenueCents += rev
        const pKey = item.productId ?? item.productName
        const prev = cEntry.productRev.get(pKey) ?? { name: item.productName, rev: 0 }
        prev.rev += rev
        cEntry.productRev.set(pKey, prev)
        periodCategorySales.set(item.categoryId, cEntry)
      }
    }
  }

  const filteredProducts = params.products.filter((p) => {
    if (fCat && p.categoryId !== fCat) return false
    if (fProd && p.id !== fProd) return false
    return true
  })

  // Highest-selling products
  const productPerf: HighestSellingProductRow[] = filteredProducts
    .map((p) => {
      const sales = periodProductSales.get(p.id)
      const lastSale = sales?.lastSaleAt ?? params.allTimeLastSaleByProduct.get(p.id) ?? null
      return {
        productId: p.id,
        name: p.name,
        slug: p.slug,
        sku: p.sku,
        image: p.image,
        categoryName: p.categoryName,
        unitsSold: sales?.units ?? 0,
        revenueCents: sales?.revenueCents ?? 0,
        currentStock: p.stock,
        lastSaleDate: lastSale ? toShopDateKey(lastSale, tz) : null,
      }
    })

  const topByUnits = [...productPerf]
    .filter((p) => p.unitsSold > 0)
    .sort((a, b) => b.unitsSold - a.unitsSold || b.revenueCents - a.revenueCents)

  const topByRevenue = [...productPerf]
    .filter((p) => p.revenueCents > 0)
    .sort((a, b) => b.revenueCents - a.revenueCents || b.unitsSold - a.unitsSold)

  // Highest-selling categories
  const totalCatRev = Array.from(periodCategorySales.values()).reduce((s, c) => s + c.revenueCents, 0)
  const categoryRankings: HighestSellingCategoryRow[] = params.categories
    .filter((c) => !fCat || c.id === fCat)
    .map((cat) => {
      const sales = periodCategorySales.get(cat.id)
      const activeCount = params.products.filter((p) => p.categoryId === cat.id && p.status === "active").length
      const topProd = sales
        ? Array.from(sales.productRev.values()).sort((a, b) => b.rev - a.rev)[0]?.name ?? "—"
        : "—"
      const rev = sales?.revenueCents ?? 0
      return {
        categoryId: cat.id,
        categoryName: cat.name,
        unitsSold: sales?.units ?? 0,
        revenueCents: rev,
        activeProductCount: activeCount,
        topProduct: topProd,
        sharePct: totalCatRev > 0 ? Math.round((rev / totalCatRev) * 1000) / 10 : 0,
      }
    })
    .sort((a, b) => b.revenueCents - a.revenueCents)

  // Unsold stock (active products/variants with stock > 0 and 0 sales in period)
  const unsoldStock: UnsoldStockRow[] = []
  const slowMoving: SlowMovingProductRow[] = []
  let totalConfiguredCostValueCents = 0
  let productsWithCostCount = 0
  let outOfStockCount = 0
  let lowStockCount = 0

  for (const p of filteredProducts) {
    if (p.status === "archived") continue

    if (p.stock === 0) outOfStockCount += 1
    else if (p.stock <= 10) lowStockCount += 1

    if (p.costPriceCents !== null && p.stock > 0) {
      totalConfiguredCostValueCents += p.costPriceCents * p.stock
      productsWithCostCount += 1
    }

    const sales = periodProductSales.get(p.id)
    const unitsSold = sales?.units ?? 0
    const revCents = sales?.revenueCents ?? 0
    const lastSale = sales?.lastSaleAt ?? params.allTimeLastSaleByProduct.get(p.id) ?? null
    const daysSinceLastSale = lastSale ? Math.max(0, Math.floor((now.getTime() - lastSale.getTime()) / DAY_MS)) : null
    const lastSaleDate = lastSale ? toShopDateKey(lastSale, tz) : null

    const hasLowStockVariant = p.variants.some((v) => v.stock > 0 && v.stock <= 5)
    const hasMultipleSizes = p.variants.filter((v) => v.type === "size").length > 1

    const risks: StockRiskType[] = []
    if (p.stock === 0) risks.push("out_of_stock")
    else if (p.stock <= 10) risks.push("low_stock")

    if (p.stock > 0 && unitsSold === 0) {
      risks.push("available_no_sales")
    }

    const sellThroughRatio = p.stock > 0 ? Math.round((unitsSold / p.stock) * 1000) / 1000 : 0
    const isStaleByDays = daysSinceLastSale === null || daysSinceLastSale >= slowDays
    const isSlowVelocity = p.stock > 0 && (unitsSold === 0 || sellThroughRatio < lowVelocityRatio)

    if (p.stock > 0 && (isStaleByDays || isSlowVelocity)) {
      if (p.stock >= 25 && sellThroughRatio < lowVelocityRatio) {
        risks.push("high_stock_low_sales")
      } else {
        risks.push("slow_moving")
      }

      slowMoving.push({
        productId: p.id,
        name: p.name,
        slug: p.slug,
        sku: p.sku,
        image: p.image,
        categoryName: p.categoryName,
        currentStock: p.stock,
        unitsSoldInPeriod: unitsSold,
        revenueCentsInPeriod: revCents,
        sellThroughRatio,
        lastSaleDate,
        daysSinceLastSale,
        unitCostCents: p.costPriceCents,
        stockCostValueCents: p.costPriceCents !== null ? p.costPriceCents * p.stock : null,
        risks,
        suggestions: buildSuggestions({
          stock: p.stock,
          unitsSold,
          daysSinceLastSale,
          hasMultipleSizes,
          hasLowStockVariant,
        }),
      })
    }

    if (p.stock > 0 && unitsSold === 0) {
      const suggestions = buildSuggestions({
        stock: p.stock,
        unitsSold: 0,
        daysSinceLastSale,
        hasMultipleSizes,
        hasLowStockVariant,
      })

      if (p.stockCells.length > 0) {
        for (const cell of p.stockCells) {
          if (cell.stock <= 0) continue
          unsoldStock.push({
            productId: p.id,
            name: p.name,
            slug: p.slug,
            sku: p.sku,
            image: p.image,
            categoryName: p.categoryName,
            size: cell.size,
            color: cell.color,
            currentStock: cell.stock,
            unitCostCents: p.costPriceCents,
            stockCostValueCents: p.costPriceCents !== null ? p.costPriceCents * cell.stock : null,
            lastSaleDate,
            daysSinceLastSale,
            stockStatus: cell.stock <= 5 ? "Low stock" : "In stock",
            risks,
            suggestions,
          })
        }
      } else {
        const sizes = p.variants.filter((v) => v.type === "size" && v.stock > 0).map((v) => v.value)
        const colors = p.variants.filter((v) => v.type === "color" && v.stock > 0).map((v) => v.value)
        unsoldStock.push({
          productId: p.id,
          name: p.name,
          slug: p.slug,
          sku: p.sku,
          image: p.image,
          categoryName: p.categoryName,
          size: sizes.length > 0 ? sizes.join(", ") : "Standard",
          color: colors.length > 0 ? colors.join(", ") : "Default",
          currentStock: p.stock,
          unitCostCents: p.costPriceCents,
          stockCostValueCents: p.costPriceCents !== null ? p.costPriceCents * p.stock : null,
          lastSaleDate,
          daysSinceLastSale,
          stockStatus: p.stock <= 10 ? "Low stock" : "In stock",
          risks,
          suggestions,
        })
      }
    }
  }

  return {
    summary: {
      totalActiveProducts: filteredProducts.filter((p) => p.status === "active").length,
      unsoldSkuCount: new Set(unsoldStock.map((u) => u.productId)).size,
      unsoldVariantRows: unsoldStock.length,
      slowMovingCount: slowMoving.length,
      outOfStockCount,
      lowStockCount,
      totalConfiguredCostValueCents: productsWithCostCount > 0 ? totalConfiguredCostValueCents : null,
      productsWithCostCount,
      hasHistoricalSnapshots: Boolean(params.hasHistoricalSnapshots),
    },
    topByUnits,
    topByRevenue,
    categoryRankings,
    unsoldStock,
    slowMoving: slowMoving.sort((a, b) => b.currentStock - a.currentStock),
  }
}
