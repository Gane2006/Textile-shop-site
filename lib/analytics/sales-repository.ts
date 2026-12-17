import "server-only"
import type { Prisma } from "@prisma/client"
import { db } from "@/lib/db"
import { DEFAULT_SHOP_TIMEZONE, addDaysToDateKey, shopDateStartToUtc, toShopDateKey } from "./timezone"
import {
  computeSalesReport,
  isValidSalesOrder,
  type AnalyticsOrder,
  type CatalogProductSummary,
  type CategorySummary,
} from "./sales-calc"
import { computeInventoryAnalytics, type InventoryProductRecord } from "./inventory-calc"

export interface ReportFilterParams {
  preset?: string
  from?: string
  to?: string
  year?: string
  categoryId?: string
  productId?: string
  variant?: string
  orderStatus?: string
  paymentStatus?: string
}

export async function getShopTimezone(): Promise<string> {
  const setting = await db.systemSetting.findUnique({ where: { key: "shop_timezone" } }).catch(() => null)
  return setting?.value || DEFAULT_SHOP_TIMEZONE
}

async function fetchNormalizedOrders(params: {
  startUtc: Date
  endUtc: Date
  orderStatus?: string
  paymentStatus?: string
}): Promise<AnalyticsOrder[]> {
  const where: Prisma.OrderWhereInput = {
    createdAt: { gte: params.startUtc, lt: params.endUtc },
  }

  const hasExplicitOrderStatus = params.orderStatus && params.orderStatus !== "all"
  const hasExplicitPaymentStatus = params.paymentStatus && params.paymentStatus !== "all"

  if (hasExplicitOrderStatus) {
    where.status = params.orderStatus
  } else if (!hasExplicitPaymentStatus) {
    where.status = { not: "cancelled" }
  }

  if (hasExplicitPaymentStatus) {
    where.paymentStatus = params.paymentStatus
  } else if (!hasExplicitOrderStatus) {
    where.paymentStatus = { in: ["paid", "partially_refunded", "refunded"] }
  }

  const orders = await db.order.findMany({
    where,
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      orderNumber: true,
      status: true,
      paymentStatus: true,
      subtotalCents: true,
      discountCents: true,
      shippingCents: true,
      taxCents: true,
      totalCents: true,
      stripeCheckoutSessionId: true,
      stripePaymentIntentId: true,
      createdAt: true,
      items: {
        select: {
          id: true,
          productId: true,
          name: true,
          variantLabel: true,
          quantity: true,
          unitPriceCents: true,
          product: {
            select: {
              sku: true,
              categoryId: true,
              category: { select: { id: true, name: true, slug: true } },
            },
          },
        },
      },
      returnRequests: {
        where: { status: { in: ["refunded", "completed"] } },
        select: { refundCents: true },
      },
    },
  })

  return orders
    .filter((o) => (hasExplicitOrderStatus || hasExplicitPaymentStatus ? true : isValidSalesOrder(o)))
    .map((o) => {
      const rmaRefund = o.returnRequests.reduce((s, r) => s + r.refundCents, 0)
      const refundedCents =
        o.paymentStatus === "refunded"
          ? Math.max(rmaRefund, o.totalCents)
          : o.paymentStatus === "partially_refunded"
            ? rmaRefund
            : 0

      return {
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        paymentStatus: o.paymentStatus,
        subtotalCents: o.subtotalCents,
        discountCents: o.discountCents,
        shippingCents: o.shippingCents,
        taxCents: o.taxCents,
        totalCents: o.totalCents,
        paymentMethod: o.stripePaymentIntentId || o.stripeCheckoutSessionId ? "Stripe Card" : "Dev / Manual",
        createdAt: o.createdAt,
        refundedCents,
        items: o.items.map((item) => ({
          id: item.id,
          productId: item.productId,
          productName: item.name,
          sku: item.product?.sku ?? "—",
          categoryId: item.product?.category?.id ?? null,
          categoryName: item.product?.category?.name ?? "Uncategorized",
          categorySlug: item.product?.category?.slug ?? "uncategorized",
          variantLabel: item.variantLabel,
          quantity: item.quantity,
          unitPriceCents: item.unitPriceCents,
        })),
      }
    })
}

export async function getCatalogMeta(): Promise<{
  categories: CategorySummary[]
  products: CatalogProductSummary[]
}> {
  const [categories, products] = await Promise.all([
    db.category.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, slug: true },
    }),
    db.product.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        sku: true,
        categoryId: true,
        stock: true,
        status: true,
        category: { select: { name: true, slug: true } },
      },
    }),
  ])

  return {
    categories,
    products: products.map((p) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      categoryId: p.categoryId,
      categoryName: p.category.name,
      categorySlug: p.category.slug,
      stock: p.stock,
      status: p.status,
    })),
  }
}

export async function generateSalesReportData(params: {
  startUtc: Date
  endUtc: Date
  fromDate: string
  toDate: string
  timeZone: string
  filters: ReportFilterParams
}) {
  const durationMs = params.endUtc.getTime() - params.startUtc.getTime()
  const prevStartUtc = new Date(params.startUtc.getTime() - durationMs)
  const prevEndUtc = params.startUtc

  const [orders, previousOrders, meta] = await Promise.all([
    fetchNormalizedOrders({
      startUtc: params.startUtc,
      endUtc: params.endUtc,
      orderStatus: params.filters.orderStatus,
      paymentStatus: params.filters.paymentStatus,
    }),
    fetchNormalizedOrders({
      startUtc: prevStartUtc,
      endUtc: prevEndUtc,
      orderStatus: params.filters.orderStatus,
      paymentStatus: params.filters.paymentStatus,
    }),
    getCatalogMeta(),
  ])

  const report = computeSalesReport({
    orders,
    previousOrders,
    categories: meta.categories,
    products: meta.products,
    filters: {
      categoryId: params.filters.categoryId,
      productId: params.filters.productId,
      variant: params.filters.variant,
    },
    timeZone: params.timeZone,
  })

  return {
    ...report,
    categories: meta.categories,
    products: meta.products,
    ordersCountRaw: orders.length,
  }
}

export async function getOrdersForShopDate(params: {
  dateKey: string
  timeZone: string
  filters?: ReportFilterParams
}) {
  const startUtc = shopDateStartToUtc(params.dateKey, params.timeZone)
  const endUtc = shopDateStartToUtc(addDaysToDateKey(params.dateKey, 1), params.timeZone)
  const orders = await fetchNormalizedOrders({
    startUtc,
    endUtc,
    orderStatus: params.filters?.orderStatus,
    paymentStatus: params.filters?.paymentStatus,
  })

  const fCat = params.filters?.categoryId && params.filters.categoryId !== "all" ? params.filters.categoryId : null
  const fProd = params.filters?.productId && params.filters.productId !== "all" ? params.filters.productId : null

  return orders
    .filter((o) => {
      if (!fCat && !fProd) return true
      return o.items.some((i) => (!fCat || i.categoryId === fCat) && (!fProd || i.productId === fProd))
    })
    .map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      status: o.status,
      paymentStatus: o.paymentStatus,
      paymentMethod: o.paymentMethod,
      totalCents: o.totalCents,
      discountCents: o.discountCents,
      refundedCents: o.refundedCents,
      itemCount: o.items.reduce((s, i) => s + i.quantity, 0),
      createdAtIso: o.createdAt.toISOString(),
      createdAtShop: toShopDateKey(o.createdAt, params.timeZone),
    }))
}

export async function generateInventoryAnalyticsData(params: {
  startUtc: Date
  endUtc: Date
  timeZone: string
  slowMovingDays?: number
  lowVelocityRatio?: number
  categoryId?: string
  productId?: string
  monthFilter?: string // YYYY-MM optional
}) {
  let effectiveStart = params.startUtc
  let effectiveEnd = params.endUtc
  let monthEndCutoff: Date | null = null

  if (params.monthFilter && /^\d{4}-\d{2}$/.test(params.monthFilter)) {
    const [y, m] = params.monthFilter.split("-").map(Number)
    const fromKey = `${params.monthFilter}-01`
    const nextMonth = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`
    effectiveStart = shopDateStartToUtc(fromKey, params.timeZone)
    effectiveEnd = shopDateStartToUtc(nextMonth, params.timeZone)
    monthEndCutoff = effectiveEnd
  }

  const [periodOrders, categories, rawProducts, lastSalesRaw, movementCount] = await Promise.all([
    fetchNormalizedOrders({ startUtc: effectiveStart, endUtc: effectiveEnd }),
    db.category.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, slug: true },
    }),
    db.product.findMany({
      where: monthEndCutoff ? { createdAt: { lt: monthEndCutoff } } : undefined,
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        slug: true,
        sku: true,
        image: true,
        categoryId: true,
        status: true,
        stock: true,
        priceCents: true,
        salePriceCents: true,
        costPriceCents: true,
        createdAt: true,
        category: { select: { name: true, slug: true } },
        variants: { select: { id: true, type: true, value: true, sku: true, stock: true } },
        stockCells: { select: { id: true, color: true, size: true, stock: true } },
      },
    }),
    db.orderItem.findMany({
      where: {
        productId: { not: null },
        order: {
          status: { not: "cancelled" },
          paymentStatus: { in: ["paid", "partially_refunded", "refunded"] },
        },
      },
      select: {
        productId: true,
        order: { select: { createdAt: true } },
      },
    }),
    db.stockMovement.count({ where: { createdAt: { lt: effectiveEnd } } }),
  ])

  const allTimeLastSaleByProduct = new Map<string, Date>()
  for (const row of lastSalesRaw) {
    if (!row.productId) continue
    const prev = allTimeLastSaleByProduct.get(row.productId)
    if (!prev || row.order.createdAt > prev) {
      allTimeLastSaleByProduct.set(row.productId, row.order.createdAt)
    }
  }

  const products: InventoryProductRecord[] = rawProducts.map((p) => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
    sku: p.sku,
    image: p.image,
    categoryId: p.categoryId,
    categoryName: p.category.name,
    categorySlug: p.category.slug,
    status: p.status,
    stock: p.stock,
    priceCents: p.priceCents,
    salePriceCents: p.salePriceCents,
    costPriceCents: p.costPriceCents,
    createdAt: p.createdAt,
    variants: p.variants,
    stockCells: p.stockCells,
  }))

  const analytics = computeInventoryAnalytics({
    products,
    categories,
    periodOrders,
    allTimeLastSaleByProduct,
    slowMovingDays: params.slowMovingDays,
    lowVelocityRatio: params.lowVelocityRatio,
    categoryId: params.categoryId,
    productId: params.productId,
    timeZone: params.timeZone,
    hasHistoricalSnapshots: movementCount > 0,
  })

  return {
    ...analytics,
    categories,
    products: products.map((p) => ({ id: p.id, name: p.name, sku: p.sku })),
  }
}
