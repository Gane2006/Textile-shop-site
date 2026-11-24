import Link from "next/link"
import { Download, PackageSearch, Search } from "lucide-react"

import { db } from "@/lib/db"
import {
  buildOrderWhere,
  orderSort,
  ordersQuery,
  parseOrderFilters,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
} from "@/lib/admin-order-filters"
import { AdminPage } from "@/components/admin/admin-page"
import { EmptyState } from "@/components/admin/empty-state"
import { OrdersTable } from "@/components/admin/orders-table"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

export const dynamic = "force-dynamic"

const PAGE_SIZE = 25

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const filters = parseOrderFilters(await searchParams)
  const where = buildOrderWhere(filters)

  const [orders, total, statusGroups] = await Promise.all([
    db.order.findMany({
      where,
      orderBy: orderSort(filters),
      skip: (filters.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        orderNumber: true,
        email: true,
        totalCents: true,
        currency: true,
        status: true,
        paymentStatus: true,
        createdAt: true,
        _count: { select: { items: true } },
      },
    }),
    db.order.count({ where }),
    db.order.groupBy({ by: ["status"], _count: { _all: true } }),
  ])

  const statusCounts = new Map(statusGroups.map((group) => [group.status, group._count._all] as const))
  const allStatusCount = statusGroups.reduce((sum, group) => sum + group._count._all, 0)
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const pageOutOfRange = filters.page > pageCount

  const rows = orders.map((order) => ({
    id: order.id,
    orderNumber: order.orderNumber,
    email: order.email,
    totalCents: order.totalCents,
    currency: order.currency,
    status: order.status,
    paymentStatus: order.paymentStatus,
    createdAt: order.createdAt.toISOString(),
    itemCount: order._count.items,
  }))

  const exportHref = `/api/admin/orders/export${ordersQuery(filters, { page: 1 })}`

  return (
    <AdminPage
      eyebrow="Commerce"
      title="Orders"
      description="Search, filter and move orders through fulfilment. Bulk changes are audited on each order."
      actions={
        <Button variant="outline" size="sm" render={<Link href={exportHref} />}>
          <Download aria-hidden="true" />
          Export CSV
        </Button>
      }
    >
      <div className="mb-4 flex flex-wrap gap-2" aria-label="Filter by order status">
        {[{ status: "all", count: allStatusCount }, ...ORDER_STATUSES.map((status) => ({ status, count: statusCounts.get(status) ?? 0 }))].map(
          (chip) => (
            <Link
              key={chip.status}
              href={`/admin/orders${ordersQuery(filters, { status: chip.status, page: 1 })}`}
              aria-current={filters.status === chip.status ? "page" : undefined}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                filters.status === chip.status
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              <span className="capitalize">{chip.status}</span>
              <span data-admin-number className="opacity-75">{chip.count}</span>
            </Link>
          ),
        )}
      </div>

      <form method="get" action="/admin/orders" className="mb-5 grid gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:grid-cols-2 lg:grid-cols-6">
        <input type="hidden" name="sort" value={filters.sort} />
        <input type="hidden" name="dir" value={filters.dir} />
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input name="q" defaultValue={filters.q} placeholder="Order number or email" aria-label="Search orders" className="pl-9" />
        </div>
        <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
          Status
          <select name="status" defaultValue={filters.status} className="h-9 rounded-lg border border-border bg-background px-2 text-sm text-foreground">
            <option value="all">All statuses</option>
            {ORDER_STATUSES.map((status) => (
              <option key={status} value={status} className="capitalize">{status}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
          Payment
          <select name="paymentStatus" defaultValue={filters.paymentStatus} className="h-9 rounded-lg border border-border bg-background px-2 text-sm text-foreground">
            <option value="all">All payments</option>
            {PAYMENT_STATUSES.map((status) => (
              <option key={status} value={status}>{status.replaceAll("_", " ")}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
          From
          <Input type="date" name="from" defaultValue={filters.from} aria-label="Created on or after" />
        </label>
        <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
          To
          <Input type="date" name="to" defaultValue={filters.to} aria-label="Created on or before" />
        </label>
        <div className="flex items-end gap-2 lg:col-span-6">
          <Button type="submit" size="sm">Apply filters</Button>
          <Button variant="ghost" size="sm" render={<Link href="/admin/orders" />}>Clear all</Button>
          <span data-admin-number className="ml-auto self-center text-xs text-muted-foreground">{total} matching</span>
        </div>
      </form>

      {pageOutOfRange ? (
        <EmptyState
          icon={PackageSearch}
          title="Page not found"
          message="That page is beyond the current result set. Start again from the first page."
          action={<Button size="sm" render={<Link href={`/admin/orders${ordersQuery(filters, { page: 1 })}`} />}>Go to page 1</Button>}
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={PackageSearch}
          title="No orders match these filters"
          message="Try clearing the search or widening the date range to see more orders."
          action={<Button size="sm" variant="outline" render={<Link href="/admin/orders" />}>Clear filters</Button>}
        />
      ) : (
        <OrdersTable rows={rows} filters={filters} total={total} pageCount={pageCount} />
      )}
    </AdminPage>
  )
}
