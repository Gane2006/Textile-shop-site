"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import { BellRing } from "lucide-react"

import { formatMoney } from "@/lib/money"
import { DataTable, type DataTableColumn } from "@/components/admin/data-table"
import { StatusPill } from "@/components/admin/status-pill"
import { StockEditor } from "@/components/admin/stock-editor"

export type ProductRow = {
  id: string
  name: string
  slug: string
  sku: string
  image: string
  priceCents: number
  salePriceCents: number | null
  currency: string
  stock: number
  status: string
  demandCount: number
  variants: Array<{ id: string; label: string; sku: string; stock: number }>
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

export function ProductsTable({ rows }: { rows: ProductRow[] }) {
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
        cell: (row) => <span data-admin-mono className="text-xs">{row.sku}</span>,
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
              {formatMoney(row.salePriceCents ?? row.priceCents, row.currency)}
            </span>
            {row.salePriceCents !== null && (
              <span data-admin-number className="ml-1 text-[11px] text-muted-foreground line-through">
                {formatMoney(row.priceCents, row.currency)}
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
    ],
    [],
  )

  return <DataTable rows={rows} columns={columns} getRowId={(row) => row.id} caption="Products and stock levels" pageSize={25} initialSort={{ key: "name", dir: "asc" }} />
}
