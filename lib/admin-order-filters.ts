import type { Prisma } from "@prisma/client"

/** Shared between the Orders table, its CSV export and the detail-page links. */
export const ORDER_STATUSES = ["pending", "processing", "shipped", "delivered", "cancelled", "refunded"] as const
export const PAYMENT_STATUSES = ["pending", "paid", "failed", "refunded", "partially_refunded"] as const
export const ORDER_SORTS = ["date", "total", "order", "status"] as const

export type OrderSort = (typeof ORDER_SORTS)[number]

export type OrderFilters = {
  status: string
  paymentStatus: string
  q: string
  from: string
  to: string
  page: number
  sort: OrderSort
  dir: "asc" | "desc"
}

type SearchParams = Record<string, string | string[] | undefined>

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "")
}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

export function parseOrderFilters(params: SearchParams): OrderFilters {
  const status = first(params.status)
  const paymentStatus = first(params.paymentStatus)
  const sort = first(params.sort)
  const page = Number.parseInt(first(params.page), 10)

  return {
    status: (ORDER_STATUSES as readonly string[]).includes(status) ? status : "all",
    paymentStatus: (PAYMENT_STATUSES as readonly string[]).includes(paymentStatus) ? paymentStatus : "all",
    q: first(params.q).trim().slice(0, 100),
    from: isIsoDate(first(params.from)) ? first(params.from) : "",
    to: isIsoDate(first(params.to)) ? first(params.to) : "",
    page: Number.isFinite(page) && page > 0 ? Math.min(page, 100_000) : 1,
    sort: (ORDER_SORTS as readonly string[]).includes(sort) ? (sort as OrderSort) : "date",
    dir: first(params.dir) === "asc" ? "asc" : "desc",
  }
}

export function buildOrderWhere(filters: OrderFilters): Prisma.OrderWhereInput {
  const where: Prisma.OrderWhereInput = {}
  if (filters.status !== "all") where.status = filters.status
  if (filters.paymentStatus !== "all") where.paymentStatus = filters.paymentStatus
  if (filters.q) {
    // SQLite LIKE is already case-insensitive; `mode: "insensitive"` is Postgres-only.
    where.OR = [{ orderNumber: { contains: filters.q } }, { email: { contains: filters.q } }]
  }
  if (filters.from || filters.to) {
    where.createdAt = {}
    if (filters.from) where.createdAt.gte = new Date(`${filters.from}T00:00:00.000Z`)
    if (filters.to) where.createdAt.lte = new Date(`${filters.to}T23:59:59.999Z`)
  }
  return where
}

export function orderSort(filters: OrderFilters): Prisma.OrderOrderByWithRelationInput[] {
  const primary: Prisma.OrderOrderByWithRelationInput =
    filters.sort === "total"
      ? { totalCents: filters.dir }
      : filters.sort === "order"
        ? { orderNumber: filters.dir }
        : filters.sort === "status"
          ? { status: filters.dir }
          : { createdAt: filters.dir }
  return [primary, { createdAt: "desc" }]
}

export function ordersQuery(filters: OrderFilters, overrides: Partial<OrderFilters> = {}): string {
  const merged = { ...filters, ...overrides }
  const params = new URLSearchParams()
  if (merged.status !== "all") params.set("status", merged.status)
  if (merged.paymentStatus !== "all") params.set("paymentStatus", merged.paymentStatus)
  if (merged.q) params.set("q", merged.q)
  if (merged.from) params.set("from", merged.from)
  if (merged.to) params.set("to", merged.to)
  if (merged.page > 1) params.set("page", String(merged.page))
  if (merged.sort !== "date") params.set("sort", merged.sort)
  if (merged.dir !== "desc") params.set("dir", merged.dir)
  const encoded = params.toString()
  return encoded ? `?${encoded}` : ""
}
