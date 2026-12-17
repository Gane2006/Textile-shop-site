"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { BellRing, Loader2, Pencil, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { apiFetch, ApiError } from "@/lib/client-api"
import { formatInr } from "@/lib/money"
import { DataTable, type DataTableColumn } from "@/components/admin/data-table"
import { ProductFormDialog, type CategoryOption } from "@/components/admin/product-form-dialog"
import { StatusPill } from "@/components/admin/status-pill"
import { StockEditor } from "@/components/admin/stock-editor"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

export type ProductRow = {
  id: string
  name: string
  slug: string
  sku: string
  categoryId: string
  brand: string
  description: string
  image: string
  priceCents: number
  salePriceCents: number | null
  currency: string
  stock: number
  status: string
  createdVia?: string
  demandCount: number
  variants: Array<{
    id: string
    name: string
    type: string
    value: string
    label: string
    sku: string
    stock: number
  }>
}

function StockChip({ stock }: { stock: number }) {
  if (stock === 0) {
    return <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive">Out of stock</span>
  }
  if (stock <= 10) {
    return <span className="rounded-full bg-warning/20 px-2 py-0.5 text-[11px] font-medium text-warning-foreground">Low stock</span>
  }
  return null
}

export function ProductsTable({ rows, categories }: { rows: ProductRow[]; categories: CategoryOption[] }) {
  const router = useRouter()
  const [editing, setEditing] = React.useState<ProductRow | null>(null)
  const [deleting, setDeleting] = React.useState<ProductRow | null>(null)
  const [deletingBusy, setDeletingBusy] = React.useState(false)

  async function deleteProduct() {
    if (!deleting) return
    setDeletingBusy(true)
    try {
      await apiFetch<{ ok: true }>(`/api/admin/products/${deleting.id}`, { method: "DELETE" })
      toast.success("Product deleted", { description: `${deleting.sku} was removed from the catalogue.` })
      setDeleting(null)
      router.refresh()
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Could not delete this product")
    } finally {
      setDeletingBusy(false)
    }
  }

  const columns = React.useMemo<DataTableColumn<ProductRow>[]>(
    () => [
      {
        key: "name",
        header: "Product",
        sortable: true,
        sortValue: (row) => row.name,
        cell: (row) => (
          <div className="flex min-w-52 items-center gap-3">
            {row.image?.startsWith("http") ? (
              <Image src={row.image} alt="" width={40} height={40} className="size-10 shrink-0 rounded-lg object-cover ring-1 ring-foreground/10" />
            ) : (
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-xs font-semibold">{row.name.slice(0, 2).toUpperCase()}</span>
            )}
            <div className="min-w-0">
              <Link href={`/products/${row.slug}`} className="block truncate font-medium hover:underline">
                {row.name}
              </Link>
              <p className="truncate text-[11px] text-muted-foreground">View product page</p>
            </div>
          </div>
        ),
      },
      {
        key: "sku",
        header: "SKU",
        sortable: true,
        sortValue: (row) => row.sku,
        cell: (row) => (
          <div className="space-y-1">
            <span data-admin-mono className="block text-xs">{row.sku}</span>
            <span
              className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-medium ${
                row.createdVia === "telegram"
                  ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              {row.createdVia === "telegram" ? "Telegram" : "Admin"}
            </span>
          </div>
        ),
      },
      {
        key: "price",
        header: "Price",
        sortable: true,
        sortValue: (row) => row.salePriceCents ?? row.priceCents,
        align: "right",
        cell: (row) => (
          <div className="whitespace-nowrap">
            <span data-admin-number className="font-medium">
              {formatInr(row.salePriceCents ?? row.priceCents)}
            </span>
            {row.salePriceCents !== null && (
              <span data-admin-number className="ml-1 text-[11px] text-muted-foreground line-through">
                {formatInr(row.priceCents)}
              </span>
            )}
          </div>
        ),
      },
      {
        key: "stock",
        header: "Stock",
        sortable: true,
        sortValue: (row) => row.stock,
        cell: (row) => (
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <StockEditor productId={row.id} stock={row.stock} label={row.name} />
              <StockChip stock={row.stock} />
            </div>
            {row.variants.length > 0 && (
              <details className="text-xs">
                <summary className="w-fit cursor-pointer text-muted-foreground hover:text-foreground">
                  {row.variants.length} variant{row.variants.length === 1 ? "" : "s"}
                </summary>
                <div className="mt-2 space-y-1.5 pl-2">
                  {row.variants.map((variant) => (
                    <div key={variant.id} className="flex flex-wrap items-center gap-2">
                      <span className="min-w-24 truncate text-[11px] text-muted-foreground">{variant.label}</span>
                      <StockEditor productId={row.id} variantId={variant.id} stock={variant.stock} label={variant.label} compact />
                      <span data-admin-mono className="text-[10px] text-muted-foreground">{variant.sku}</span>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        ),
      },
      {
        key: "status",
        header: "Status",
        sortable: true,
        sortValue: (row) => row.status,
        cell: (row) => <StatusPill status={row.status} />,
      },
      {
        key: "demand",
        header: "Demand",
        sortable: true,
        sortValue: (row) => row.demandCount,
        align: "right",
        cell: (row) =>
          row.demandCount > 0 ? (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-chart-2" title="Notify requests from shoppers">
              <BellRing className="size-3" aria-hidden="true" />
              <span data-admin-number>{row.demandCount}</span>
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">—</span>
          ),
      },
      {
        key: "actions",
        header: <span className="sr-only">Actions</span>,
        align: "right",
        cell: (row) => (
          <div className="flex justify-end gap-1">
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              aria-label={`Edit ${row.name}`}
              title="Edit product"
              onClick={() => setEditing(row)}
            >
              <Pencil className="size-3" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              aria-label={`Delete ${row.name}`}
              title="Delete product"
              onClick={() => setDeleting(row)}
            >
              <Trash2 className="size-3 text-destructive" aria-hidden="true" />
            </Button>
          </div>
        ),
      },
    ],
    [],
  )

  return (
    <>
      <DataTable rows={rows} columns={columns} getRowId={(row) => row.id} caption="Products and stock levels" pageSize={25} initialSort={{ key: "name", dir: "asc" }} />

      {editing && (
        <ProductFormDialog
          key={editing.id}
          categories={categories}
          product={editing}
          open
          onOpenChange={(next) => { if (!next) setEditing(null) }}
        />
      )}

      <Dialog open={deleting !== null} onOpenChange={(next) => { if (!deletingBusy && !next) setDeleting(null) }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-heading text-base font-semibold">Delete this product?</DialogTitle>
            <DialogDescription>
              {deleting
                ? `${deleting.name} (${deleting.sku}) will be permanently removed from the catalogue.`
                : "This product will be permanently removed."}
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-lg bg-destructive/10 p-3 text-xs leading-relaxed text-destructive">
            Variants, reviews, questions, wishlists, reservations and notify requests are removed with it. Any cart items
            containing this product are cleared too. Order history is preserved.
          </div>
          <DialogFooter>
            <Button type="button" variant="destructive" onClick={deleteProduct} disabled={deletingBusy}>
              {deletingBusy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              Delete product
            </Button>
            <Button type="button" variant="ghost" onClick={() => setDeleting(null)} disabled={deletingBusy}>
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
