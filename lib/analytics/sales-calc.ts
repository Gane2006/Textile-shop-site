import { roundHalfUp } from "@/lib/money"
import { formatMonthLabel, toShopDateKey, toShopMonthKey, DEFAULT_SHOP_TIMEZONE } from "./timezone"

export interface AnalyticsOrderItem {
  id: string
  productId: string | null
  productName: string
  sku: string
  categoryId: string | null
  categoryName: string
  categorySlug: string
  variantLabel: string
  quantity: number
  unitPriceCents: number
}

export interface AnalyticsOrder {
  id: string
  orderNumber: string
  status: string
  paymentStatus: string
  subtotalCents: number
  discountCents: number
  shippingCents: number
  taxCents: number
  totalCents: number
  paymentMethod: string
  createdAt: Date
  refundedCents: number
  items: AnalyticsOrderItem[]
}

export interface CatalogProductSummary {
  id: string
  name: string
  sku: string
  categoryId: string
  categoryName: string
  categorySlug: string
  stock: number
  status: string
}

export interface CategorySummary {
  id: string
  name: string
  slug: string
}

export interface SalesSummary {
  totalOrders: number
  unitsSold: number
  grossSalesCents: number
  discountsCents: number
  refundsCents: number
  netSalesCents: number
  aovCents: number
}

export interface DateSalesRow {
  date: string
  totalOrders: number
  unitsSold: number
  grossSalesCents: number
  discountsCents: number
  refundsCents: number
  netSalesCents: number
  paymentMethods: string
}

export interface MonthSalesRow {
  month: string
  monthLabel: string
  totalOrders: number
  unitsSold: number
  grossSalesCents: number
  discountsCents: number
  refundsCents: number
  netSalesCents: number
  topProduct: string
  topCategory: string
}

export interface CategorySalesRow {
  categoryId: string
  categoryName: string
  categorySlug: string
  unitsSold: number
  orderCount: number
  grossRevenueCents: number
  netSalesCents: number
  sharePct: number
  topProduct: string
  lowestProduct: string
}

export interface ProductSalesRow {
  productId: string
  name: string
  sku: string
  categoryName: string
  unitsSold: number
  revenueCents: number
  avgSellingPriceCents: number
  currentStock: number
  lastSaleDate: string | null
  trendPct: number | null
}

/**
 * Valid revenue order rule:
 * Exclude cancelled orders and unpaid (pending/failed) orders unless the caller
 * explicitly requested a specific status/paymentStatus filter.
 */
export function isValidSalesOrder(order: Pick<AnalyticsOrder, "status" | "paymentStatus">): boolean {
  if (order.status === "cancelled") return false
  return (
    order.paymentStatus === "paid" ||
    order.paymentStatus === "partially_refunded" ||
    order.paymentStatus === "refunded"
  )
}

/**
 * Compute proportional order-level discount and refund for a filtered subset of items
 * within an order, avoiding double-counting when multiple items belong to the same order.
 */
function allocatedOrderFinancials(
  order: AnalyticsOrder,
  matchedItems: AnalyticsOrderItem[],
): { grossCents: number; discountCents: number; refundCents: number; units: number } {
  const grossCents = matchedItems.reduce((sum, item) => sum + item.unitPriceCents * item.quantity, 0)
  const units = matchedItems.reduce((sum, item) => sum + item.quantity, 0)

  if (matchedItems.length === order.items.length) {
    // Unfiltered order: use exact order totals
    const orderGross = order.items.length > 0 ? grossCents : order.subtotalCents
    return {
      grossCents: orderGross,
      discountCents: order.discountCents,
      refundCents: order.refundedCents,
      units,
    }
  }

  const orderItemsGross = order.items.reduce((sum, item) => sum + item.unitPriceCents * item.quantity, 0)
  const ratio = orderItemsGross > 0 ? grossCents / orderItemsGross : 0
  return {
    grossCents,
    discountCents: roundHalfUp(order.discountCents * ratio),
    refundCents: roundHalfUp(order.refundedCents * ratio),
    units,
  }
}

export function computeSalesReport(params: {
  orders: AnalyticsOrder[]
  previousOrders?: AnalyticsOrder[]
  categories: CategorySummary[]
  products: CatalogProductSummary[]
  filters?: {
    categoryId?: string
    productId?: string
    variant?: string
  }
  timeZone?: string
}) {
  const tz = params.timeZone ?? DEFAULT_SHOP_TIMEZONE
  const fCat = params.filters?.categoryId && params.filters.categoryId !== "all" ? params.filters.categoryId : null
  const fProd = params.filters?.productId && params.filters.productId !== "all" ? params.filters.productId : null
  const fVar = params.filters?.variant && params.filters.variant !== "all" ? params.filters.variant.toLowerCase() : null

  const itemMatches = (item: AnalyticsOrderItem) => {
    if (fCat && item.categoryId !== fCat) return false
    if (fProd && item.productId !== fProd) return false
    if (fVar && !item.variantLabel.toLowerCase().includes(fVar)) return false
    return true
  }

  let totalOrders = 0
  let unitsSold = 0
  let grossSalesCents = 0
  let discountsCents = 0
  let refundsCents = 0

  const dateMap = new Map<
    string,
    {
      totalOrders: number
      unitsSold: number
      grossSalesCents: number
      discountsCents: number
      refundsCents: number
      methods: Set<string>
    }
  >()

  const monthMap = new Map<
    string,
    {
      totalOrders: number
      unitsSold: number
      grossSalesCents: number
      discountsCents: number
      refundsCents: number
      productRev: Map<string, number>
      categoryRev: Map<string, number>
    }
  >()

  const categoryMap = new Map<
    string,
    {
      categoryId: string
      categoryName: string
      categorySlug: string
      unitsSold: number
      orderIds: Set<string>
      grossRevenueCents: number
      discountsCents: number
      refundsCents: number
      productUnits: Map<string, { name: string; units: number }>
    }
  >()

  for (const cat of params.categories) {
    categoryMap.set(cat.id, {
      categoryId: cat.id,
      categoryName: cat.name,
      categorySlug: cat.slug,
      unitsSold: 0,
      orderIds: new Set(),
      grossRevenueCents: 0,
      discountsCents: 0,
      refundsCents: 0,
      productUnits: new Map(),
    })
  }

  const productSalesMap = new Map<
    string,
    {
      unitsSold: number
      revenueCents: number
      lastSaleDate: string | null
    }
  >()

  for (const order of params.orders) {
    const matched = order.items.filter(itemMatches)
    if ((fCat || fProd || fVar) && matched.length === 0) continue

    const fin = allocatedOrderFinancials(order, matched)
    totalOrders += 1
    unitsSold += fin.units
    grossSalesCents += fin.grossCents
    discountsCents += fin.discountCents
    refundsCents += fin.refundCents

    const dateKey = toShopDateKey(order.createdAt, tz)
    const dEntry = dateMap.get(dateKey) ?? {
      totalOrders: 0,
      unitsSold: 0,
      grossSalesCents: 0,
      discountsCents: 0,
      refundsCents: 0,
      methods: new Set<string>(),
    }
    dEntry.totalOrders += 1
    dEntry.unitsSold += fin.units
    dEntry.grossSalesCents += fin.grossCents
    dEntry.discountsCents += fin.discountCents
    dEntry.refundsCents += fin.refundCents
    dEntry.methods.add(order.paymentMethod)
    dateMap.set(dateKey, dEntry)

    const monthKey = toShopMonthKey(order.createdAt, tz)
    const mEntry = monthMap.get(monthKey) ?? {
      totalOrders: 0,
      unitsSold: 0,
      grossSalesCents: 0,
      discountsCents: 0,
      refundsCents: 0,
      productRev: new Map<string, number>(),
      categoryRev: new Map<string, number>(),
    }
    mEntry.totalOrders += 1
    mEntry.unitsSold += fin.units
    mEntry.grossSalesCents += fin.grossCents
    mEntry.discountsCents += fin.discountCents
    mEntry.refundsCents += fin.refundCents

    const orderItemsTotal = order.items.reduce((s, i) => s + i.unitPriceCents * i.quantity, 0)

    for (const item of matched) {
      const itemRev = item.unitPriceCents * item.quantity
      mEntry.productRev.set(item.productName, (mEntry.productRev.get(item.productName) ?? 0) + itemRev)
      mEntry.categoryRev.set(item.categoryName, (mEntry.categoryRev.get(item.categoryName) ?? 0) + itemRev)

      if (item.categoryId) {
        const cEntry = categoryMap.get(item.categoryId) ?? {
          categoryId: item.categoryId,
          categoryName: item.categoryName,
          categorySlug: item.categorySlug,
          unitsSold: 0,
          orderIds: new Set<string>(),
          grossRevenueCents: 0,
          discountsCents: 0,
          refundsCents: 0,
          productUnits: new Map<string, { name: string; units: number }>(),
        }
        const itemShare = orderItemsTotal > 0 ? itemRev / orderItemsTotal : 0
        cEntry.unitsSold += item.quantity
        cEntry.orderIds.add(order.id)
        cEntry.grossRevenueCents += itemRev
        cEntry.discountsCents += roundHalfUp(order.discountCents * itemShare)
        cEntry.refundsCents += roundHalfUp(order.refundedCents * itemShare)
        const pKey = item.productId ?? item.productName
        const prevProd = cEntry.productUnits.get(pKey) ?? { name: item.productName, units: 0 }
        prevProd.units += item.quantity
        cEntry.productUnits.set(pKey, prevProd)
        categoryMap.set(item.categoryId, cEntry)
      }

      if (item.productId) {
        const pEntry = productSalesMap.get(item.productId) ?? {
          unitsSold: 0,
          revenueCents: 0,
          lastSaleDate: null,
        }
        pEntry.unitsSold += item.quantity
        pEntry.revenueCents += itemRev
        if (!pEntry.lastSaleDate || dateKey > pEntry.lastSaleDate) {
          pEntry.lastSaleDate = dateKey
        }
        productSalesMap.set(item.productId, pEntry)
      }
    }

    monthMap.set(monthKey, mEntry)
  }

  // Previous period product revenue for trend calculation
  const prevProductRev = new Map<string, number>()
  let prevNetSalesCents = 0
  for (const order of params.previousOrders ?? []) {
    const matched = order.items.filter(itemMatches)
    if ((fCat || fProd || fVar) && matched.length === 0) continue
    const fin = allocatedOrderFinancials(order, matched)
    prevNetSalesCents += fin.grossCents - fin.discountCents - fin.refundCents
    for (const item of matched) {
      if (item.productId) {
        prevProductRev.set(
          item.productId,
          (prevProductRev.get(item.productId) ?? 0) + item.unitPriceCents * item.quantity,
        )
      }
    }
  }

  const netSalesCents = grossSalesCents - discountsCents - refundsCents
  const summary: SalesSummary = {
    totalOrders,
    unitsSold,
    grossSalesCents,
    discountsCents,
    refundsCents,
    netSalesCents,
    aovCents: totalOrders > 0 ? roundHalfUp(netSalesCents / totalOrders) : 0,
  }

  const dateWise: DateSalesRow[] = Array.from(dateMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, d]) => ({
      date,
      totalOrders: d.totalOrders,
      unitsSold: d.unitsSold,
      grossSalesCents: d.grossSalesCents,
      discountsCents: d.discountsCents,
      refundsCents: d.refundsCents,
      netSalesCents: d.grossSalesCents - d.discountsCents - d.refundsCents,
      paymentMethods: Array.from(d.methods).join(", "),
    }))

  const monthWise: MonthSalesRow[] = Array.from(monthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, m]) => {
      const topProduct =
        Array.from(m.productRev.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "—"
      const topCategory =
        Array.from(m.categoryRev.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "—"
      return {
        month,
        monthLabel: formatMonthLabel(month),
        totalOrders: m.totalOrders,
        unitsSold: m.unitsSold,
        grossSalesCents: m.grossSalesCents,
        discountsCents: m.discountsCents,
        refundsCents: m.refundsCents,
        netSalesCents: m.grossSalesCents - m.discountsCents - m.refundsCents,
        topProduct,
        topCategory,
      }
    })

  const totalCatNet = Array.from(categoryMap.values()).reduce(
    (sum, c) => sum + Math.max(0, c.grossRevenueCents - c.discountsCents - c.refundsCents),
    0,
  )

  const categoryWise: CategorySalesRow[] = Array.from(categoryMap.values())
    .map((c) => {
      const catNet = c.grossRevenueCents - c.discountsCents - c.refundsCents
      const sortedProds = Array.from(c.productUnits.values()).sort((a, b) => b.units - a.units)
      return {
        categoryId: c.categoryId,
        categoryName: c.categoryName,
        categorySlug: c.categorySlug,
        unitsSold: c.unitsSold,
        orderCount: c.orderIds.size,
        grossRevenueCents: c.grossRevenueCents,
        netSalesCents: catNet,
        sharePct: totalCatNet > 0 ? Math.round((Math.max(0, catNet) / totalCatNet) * 1000) / 10 : 0,
        topProduct: sortedProds[0]?.name ?? "—",
        lowestProduct: sortedProds.length > 0 ? sortedProds[sortedProds.length - 1]!.name : "—",
      }
    })
    .sort((a, b) => b.netSalesCents - a.netSalesCents)

  const productWise: ProductSalesRow[] = params.products
    .filter((p) => {
      if (fCat && p.categoryId !== fCat) return false
      if (fProd && p.id !== fProd) return false
      return true
    })
    .map((p) => {
      const sold = productSalesMap.get(p.id)
      const units = sold?.unitsSold ?? 0
      const rev = sold?.revenueCents ?? 0
      const prevRev = prevProductRev.get(p.id) ?? 0
      let trendPct: number | null = null
      if (prevRev > 0) {
        trendPct = Math.round(((rev - prevRev) / prevRev) * 1000) / 10
      } else if (rev > 0) {
        trendPct = 100
      }
      return {
        productId: p.id,
        name: p.name,
        sku: p.sku,
        categoryName: p.categoryName,
        unitsSold: units,
        revenueCents: rev,
        avgSellingPriceCents: units > 0 ? roundHalfUp(rev / units) : 0,
        currentStock: p.stock,
        lastSaleDate: sold?.lastSaleDate ?? null,
        trendPct,
      }
    })

  const top10ByRevenue = [...productWise]
    .filter((p) => p.revenueCents > 0)
    .sort((a, b) => b.revenueCents - a.revenueCents)
    .slice(0, 10)

  const top10ByUnits = [...productWise]
    .filter((p) => p.unitsSold > 0)
    .sort((a, b) => b.unitsSold - a.unitsSold)
    .slice(0, 10)

  const overallTrendPct =
    prevNetSalesCents > 0
      ? Math.round(((netSalesCents - prevNetSalesCents) / prevNetSalesCents) * 1000) / 10
      : netSalesCents > 0
        ? 100
        : null

  return {
    summary,
    dateWise,
    monthWise,
    categoryWise,
    productWise,
    top10ByRevenue,
    top10ByUnits,
    previousNetSalesCents: prevNetSalesCents,
    overallTrendPct,
  }
}
