"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowDown, ArrowUp, ChevronRight, ChevronsUpDown, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { apiFetch, ApiError } from "@/lib/client-api"
import { formatMoney } from "@/lib/money"
import { ordersQuery, type OrderFilters, type OrderSort } from "@/lib/admin-order-filters"
import { cn } from "@/lib/utils"
import { StatusPill } from "@/components/admin/status-pill"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

export type OrderRow = {
  id: string
  orderNumber: string
  email: string
  totalCents: number
  currency: string
  status: string
  paymentStatus: string
  createdAt: string
  itemCount: number
}

const BULK_STATUSES = ["pending", "processing", "shipped", "delivered"] as const

function SortHeader({
  label,
  href,
  active,
  dir,
}: {
  label: string
  href: string
  active: boolean
  dir: OrderFilters["dir"]
}) {
  const Icon = !active ? ChevronsUpDown : dir === "asc" ? ArrowUp : ArrowDown
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1 rounded px-1 py-0.5 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      aria-label={`Sort by ${label}${active ? `, currently ${dir}ending` : ""}`}
    >
      {label}
      <Icon className={cn("size-3", !active && "opacity-50")} aria-hidden="true" />
    </Link>
  )
}

export function OrdersTable({
  rows,
  filters,
  total,
  pageCount,
}: {
  rows: OrderRow[]
  filters: OrderFilters
  total: number
  pageCount: number
}) {
  const router = useRouter()
  const [selected, setSelected] = React.useState<string[]>([])
  const [bulkStatus, setBulkStatus] = React.useState<string>("processing")
  const [confirming, setConfirming] = React.useState(false)
  const [busy, setBusy] = React.useState(false)

  const allChecked = rows.length > 0 && rows.every((row) => selected.includes(row.id))
  const someChecked = rows.some((row) => selected.includes(row.id)) && !allChecked

  function toggleAll() {
    setSelected(allChecked ? [] : rows.map((row) => row.id))
    setConfirming(false)
  }

  function toggleOne(id: string) {
    setSelected((current) => (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]))
    setConfirming(false)
  }

  function sortUrl(key: OrderSort): string {
    const nextDir = filters.sort === key && filters.dir === "asc" ? "desc" : "asc"
    return `/admin/orders${ordersQuery(filters, { sort: key, dir: nextDir, page: 1 })}`
  }

  async function applyBulk() {
    if (selected.length === 0) return
    setBusy(true)
    try {
      const result = await apiFetch<{ updated: number }>("/api/admin/orders/bulk", {
        method: "PATCH",
        body: { orderIds: selected, status: bulkStatus },
      })
      toast.success(`Updated ${result.updated} order${result.updated === 1 ? "" : "s"}`, {
        description: "An audit note was added to each order.",
      })
      setSelected([])
      setConfirming(false)
      router.refresh()
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Bulk update failed")
    } finally {
      setBusy(false)
    }
  }

  const rangeStart = (filters.page - 1) * 25 + 1
  const rangeEnd = Math.min(filters.page * 25, total)

  return (
    <div className="space-y-3">
      {selected.length > 0 && (
        <div className="flex flex-col gap-3 rounded-xl bg-card p-3 ring-1 ring-primary/30 sm:flex-row sm:items-center">
          <p className="text-sm font-medium">
            {selected.length} order{selected.length === 1 ? "" : "s"} selected
          </p>
          <div className="flex flex-1 flex-wrap items-center gap-2 sm:justify-end">
            <label htmlFor="bulk-status" className="text-xs text-muted-foreground">Set status to</label>
            <select
              id="bulk-status"
              value={bulkStatus}
              onChange={(event) => {
                setBulkStatus(event.target.value)
                setConfirming(false)
              }}
              className="h-9 rounded-lg border border-border bg-background px-2 text-sm"
            >
              {BULK_STATUSES.map((status) => (
                <option key={status} value={status} className="capitalize">{status}</option>
              ))}
            </select>
            {confirming ? (
              <>
                <span className="text-xs text-warning-foreground">
                  This changes {selected.length} order{selected.length === 1 ? "" : "s"} and writes an audit note.
                </span>
                <Button size="sm" variant="destructive" onClick={applyBulk} disabled={busy}>
                  {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                  Confirm update
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirming(false)} disabled={busy}>
                  Cancel
                </Button>
              </>
            ) : (
              <Button size="sm" onClick={() => setConfirming(true)}>
                Review change
              </Button>
            )}
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
        <Table data-admin-table>
          <caption className="sr-only">Orders matching the current filters</caption>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-10">
                <Checkbox
                  checked={allChecked}
                  onCheckedChange={toggleAll}
                  aria-label={someChecked ? "Select all orders on this page (some selected)" : "Select all orders on this page"}
                />
              </TableHead>
              <TableHead>
                <SortHeader label="Order" href={sortUrl("order")} active={filters.sort === "order"} dir={filters.dir} />
              </TableHead>
              <TableHead>
                <SortHeader label="Placed" href={sortUrl("date")} active={filters.sort === "date"} dir={filters.dir} />
              </TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Payment</TableHead>
              <TableHead>
                <SortHeader label="Status" href={sortUrl("status")} active={filters.sort === "status"} dir={filters.dir} />
              </TableHead>
              <TableHead className="text-right">Items</TableHead>
              <TableHead className="text-right">
                <SortHeader label="Total" href={sortUrl("total")} active={filters.sort === "total"} dir={filters.dir} />
              </TableHead>
              <TableHead className="w-8"><span className="sr-only">Open</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const checked = selected.includes(row.id)
              return (
                <TableRow key={row.id} data-state={checked ? "selected" : undefined}>
                  <TableCell>
                    <Checkbox checked={checked} onCheckedChange={() => toggleOne(row.id)} aria-label={`Select order ${row.orderNumber}`} />
                  </TableCell>
                  <TableCell>
                    <Link href={`/admin/orders/${row.id}`} data-admin-mono className="font-medium text-primary hover:underline">
                      {row.orderNumber}
                    </Link>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    <time dateTime={row.createdAt}>
                      {new Date(row.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                    </time>
                  </TableCell>
                  <TableCell className="max-w-48 truncate text-muted-foreground">{row.email}</TableCell>
                  <TableCell><StatusPill status={row.paymentStatus} /></TableCell>
                  <TableCell><StatusPill status={row.status} /></TableCell>
                  <TableCell data-admin-number className="text-right text-muted-foreground">{row.itemCount}</TableCell>
                  <TableCell data-admin-number className="text-right font-medium">{formatMoney(row.totalCents, row.currency)}</TableCell>
                  <TableCell>
                    <Link
                      href={`/admin/orders/${row.id}`}
                      aria-label={`Open order ${row.orderNumber}`}
                      className="inline-flex rounded p-1 text-muted-foreground hover:text-foreground"
                    >
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </Link>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>

      <div className="flex flex-col gap-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <span data-admin-number>
          Showing {rangeStart}–{rangeEnd} of {total} orders · page {filters.page} of {pageCount}
        </span>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={filters.page <= 1}
            render={<Link href={`/admin/orders${ordersQuery(filters, { page: Math.max(1, filters.page - 1) })}`} />}
          >
            Previous
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={filters.page >= pageCount}
            render={<Link href={`/admin/orders${ordersQuery(filters, { page: Math.min(pageCount, filters.page + 1) })}`} />}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  )
}
