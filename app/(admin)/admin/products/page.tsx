import Link from "next/link"
import type { Prisma } from "@prisma/client"
import { Boxes, Search } from "lucide-react"

import { db } from "@/lib/db"
import { AddProductDialog } from "@/components/admin/add-product-dialog"
import { AdminPage } from "@/components/admin/admin-page"
import { EmptyState } from "@/components/admin/empty-state"
import { ProductsTable } from "@/components/admin/products-table"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export const dynamic = "force-dynamic"

const STATUSES = ["active", "draft", "archived"] as const
const STOCK_FILTERS = ["all", "low", "out", "in"] as const
const SOURCE_FILTERS = ["all", "admin", "telegram"] as const
const PAGE_SIZE = 25

type Filters = { q: string; status: string; filter: string; source: string; page: number }

function query(filters: Filters, overrides: Partial<Filters> = {}): string {
  const merged = { ...filters, ...overrides }
  const params = new URLSearchParams()
  if (merged.q) params.set("q", merged.q)
  if (merged.status !== "all") params.set("status", merged.status)
  if (merged.filter !== "all") params.set("filter", merged.filter)
  if (merged.source !== "all") params.set("source", merged.source)
  if (merged.page > 1) params.set("page", String(merged.page))
  const encoded = params.toString()
  return encoded ? `?${encoded}` : ""
}

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const value = (key: string) => {
    const raw = params[key]
    return (Array.isArray(raw) ? raw[0] : raw) ?? ""
  }
  const pageNumber = Number.parseInt(value("page"), 10)
  const filters: Filters = {
    q: value("q").trim().slice(0, 100),
    status: (STATUSES as readonly string[]).includes(value("status")) ? value("status") : "all",
    filter: (STOCK_FILTERS as readonly string[]).includes(value("filter")) ? value("filter") : "all",
    source: (SOURCE_FILTERS as readonly string[]).includes(value("source")) ? value("source") : "all",
    page: Number.isFinite(pageNumber) && pageNumber > 0 ? pageNumber : 1,
  }

  const where: Prisma.ProductWhereInput = {}
  if (filters.status !== "all") where.status = filters.status
  if (filters.source !== "all") where.createdVia = filters.source
  if (filters.q) {
    where.OR = [{ name: { contains: filters.q } }, { sku: { contains: filters.q } }, { slug: { contains: filters.q } }]
  }
  if (filters.filter === "low") {
    where.status = "active"
    where.stock = { gt: 0, lte: 10 }
  } else if (filters.filter === "out") {
    where.status = "active"
    where.stock = 0
  } else if (filters.filter === "in") {
    where.stock = { gt: 10 }
  }

  const [products, total, statusGroups, lowCount, outCount, categories] = await Promise.all([
    db.product.findMany({
      where,
      orderBy: [{ stock: "asc" }, { name: "asc" }],
      skip: (filters.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        name: true,
        slug: true,
        sku: true,
        categoryId: true,
        brand: true,
        description: true,
        image: true,
        priceCents: true,
        salePriceCents: true,
        currency: true,
        stock: true,
        status: true,
        createdVia: true,
        _count: { select: { notifyRequests: true } },
        variants: { select: { id: true, name: true, type: true, value: true, sku: true, stock: true } },
      },
    }),
    db.product.count({ where }),
    db.product.groupBy({ by: ["status"], _count: { _all: true } }),
    db.product.count({ where: { status: "active", stock: { gt: 0, lte: 10 } } }),
    db.product.count({ where: { status: "active", stock: 0 } }),
    db.category.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, slug: true },
    }),
  ])

  const statusCounts = new Map(statusGroups.map((group) => [group.status, group._count._all] as const))
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const rows = products.map((product) => ({
    id: product.id,
    name: product.name,
    slug: product.slug,
    sku: product.sku,
    categoryId: product.categoryId,
    brand: product.brand,
    description: product.description,
    image: product.image,
    priceCents: product.priceCents,
    salePriceCents: product.salePriceCents,
    currency: product.currency,
    stock: product.stock,
    status: product.status,
    createdVia: product.createdVia,
    demandCount: product._count.notifyRequests,
    variants: product.variants.map((variant) => ({
      id: variant.id,
      name: variant.name,
      type: variant.type,
      value: variant.value,
      label: variant.type === "color" ? `color: ${variant.name}` : `${variant.type}: ${variant.value}`,
      sku: variant.sku,
      stock: variant.stock,
    })),
  }))

  return (
    <AdminPage
      eyebrow="Catalog"
      title="Products & Stock"
      description="Live catalogue levels. Edit a stock value and press Enter — changes save immediately and roll back with a toast on error."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-warning/20 px-3 py-1.5 text-xs font-medium text-warning-foreground">
            {lowCount} low · {outCount} out of stock
          </span>
          <AddProductDialog categories={categories} />
        </div>
      }
    >
      <div className="mb-4 flex flex-wrap gap-2" aria-label="Filter by stock level">
        {(STOCK_FILTERS as readonly string[]).map((filter) => (
          <Link
            key={filter}
            href={query(filters, { filter, page: 1 })}
            aria-current={filters.filter === filter ? "page" : undefined}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
              filters.filter === filter
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            {filter === "in" ? "In stock" : filter === "all" ? "All stock" : filter}
          </Link>
        ))}
      </div>

      <form method="get" action="/admin/products" className="mb-5 flex flex-wrap items-end gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <input type="hidden" name="filter" value={filters.filter} />
        <label className="min-w-56 flex-1">
          <span className="mb-1.5 block text-xs text-muted-foreground">Search name or SKU</span>
          <span className="relative block">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input name="q" defaultValue={filters.q} placeholder="e.g. EM-TSHIRT-M" className="pl-9" />
          </span>
        </label>
        <label className="w-40">
          <span className="mb-1.5 block text-xs text-muted-foreground">Product status</span>
          <select name="status" defaultValue={filters.status} className="h-9 w-full rounded-lg border border-border bg-background px-2 text-sm text-foreground">
            <option value="all">All statuses</option>
            {STATUSES.map((status) => (
              <option key={status} value={status} className="capitalize">{status}</option>
            ))}
          </select>
        </label>
        <label className="w-44">
          <span className="mb-1.5 block text-xs text-muted-foreground">Created via</span>
          <select name="source" defaultValue={filters.source} className="h-9 w-full rounded-lg border border-border bg-background px-2 text-sm text-foreground">
            <option value="all">All products</option>
            <option value="admin">Created through admin</option>
            <option value="telegram">Created through Telegram</option>
          </select>
        </label>
        <Button type="submit" size="sm">Apply</Button>
        <Button variant="ghost" size="sm" render={<Link href="/admin/products" />}>Clear</Button>
        <span className="ml-auto self-center text-xs text-muted-foreground">
          {total} products · {statusCounts.get("active") ?? 0} active
        </span>
      </form>

      {rows.length === 0 ? (
        filters.page > pageCount ? (
          <EmptyState
            icon={Boxes}
            title="Page not found"
            message="That page is beyond the catalogue. Return to the first page to continue."
            action={<Button size="sm" render={<Link href={`/admin/products${query(filters, { page: 1 })}`} />}>Go to page 1</Button>}
          />
        ) : (
          <EmptyState
            icon={Boxes}
            title="No products match these filters"
            message="Try a different SKU, status or stock filter to find the product you need."
            action={<Button size="sm" variant="outline" render={<Link href="/admin/products" />}>Clear filters</Button>}
          />
        )
      ) : (
        <>
          <ProductsTable rows={rows} categories={categories} />
          {pageCount > 1 && (
            <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
              <span>Page {filters.page} of {pageCount} · {total} products</span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={filters.page <= 1}
                  render={<Link href={`/admin/products${query(filters, { page: filters.page - 1 })}`} />}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={filters.page >= pageCount}
                  render={<Link href={`/admin/products${query(filters, { page: filters.page + 1 })}`} />}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </AdminPage>
  )
}
