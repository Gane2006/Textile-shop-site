"use client"

import * as React from "react"
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react"

import { cn } from "@/lib/utils"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

export type DataTableColumn<T> = {
  key: string
  header: React.ReactNode
  cell: (row: T) => React.ReactNode
  sortable?: boolean
  sortValue?: (row: T) => string | number
  align?: "left" | "right" | "center"
  headClassName?: string
  cellClassName?: string
}

export function DataTable<T>({
  rows,
  columns,
  getRowId,
  selectable = false,
  selectedIds,
  onSelectedIdsChange,
  toolbar,
  emptyState,
  pageSize = 0,
  initialSort,
  caption,
}: {
  rows: T[]
  columns: DataTableColumn<T>[]
  getRowId: (row: T) => string
  selectable?: boolean
  selectedIds?: string[]
  onSelectedIdsChange?: (ids: string[]) => void
  toolbar?: React.ReactNode
  emptyState?: React.ReactNode
  /** 0 disables client-side pagination (use server pagination instead). */
  pageSize?: number
  initialSort?: { key: string; dir: "asc" | "desc" }
  caption?: string
}) {
  const [sort, setSort] = React.useState<{ key: string; dir: "asc" | "desc" } | null>(initialSort ?? null)
  const [page, setPage] = React.useState(0)
  const [internalSelected, setInternalSelected] = React.useState<string[]>([])
  const controlled = selectedIds !== undefined && onSelectedIdsChange !== undefined
  const selected = controlled ? selectedIds! : internalSelected

  const setSelected = React.useCallback(
    (next: string[]) => {
      if (controlled) onSelectedIdsChange!(next)
      else setInternalSelected(next)
    },
    [controlled, onSelectedIdsChange],
  )

  const sorted = React.useMemo(() => {
    if (!sort) return rows
    const column = columns.find((col) => col.key === sort.key)
    if (!column?.sortValue) return rows
    const factor = sort.dir === "asc" ? 1 : -1
    return [...rows].sort((a, b) => {
      const av = column.sortValue!(a)
      const bv = column.sortValue!(b)
      if (typeof av === "number" && typeof bv === "number") return (av - bv) * factor
      return String(av).localeCompare(String(bv), undefined, { numeric: true }) * factor
    })
  }, [rows, columns, sort])

  const pageCount = pageSize > 0 ? Math.max(1, Math.ceil(sorted.length / pageSize)) : 1
  const safePage = Math.min(page, pageCount - 1)
  const visible = pageSize > 0 ? sorted.slice(safePage * pageSize, (safePage + 1) * pageSize) : sorted

  const allVisibleIds = visible.map(getRowId)
  const allChecked = allVisibleIds.length > 0 && allVisibleIds.every((id) => selected.includes(id))
  const someChecked = allVisibleIds.some((id) => selected.includes(id)) && !allChecked

  function toggleAll() {
    if (allChecked) {
      setSelected(selected.filter((id) => !allVisibleIds.includes(id)))
    } else {
      setSelected(Array.from(new Set([...selected, ...allVisibleIds])))
    }
  }

  function toggleOne(id: string) {
    setSelected(selected.includes(id) ? selected.filter((value) => value !== id) : [...selected, id])
  }

  function toggleSort(column: DataTableColumn<T>) {
    if (!column.sortable || !column.sortValue) return
    setSort((current) => {
      if (current?.key !== column.key) return { key: column.key, dir: "asc" }
      return { key: column.key, dir: current.dir === "asc" ? "desc" : "asc" }
    })
  }

  if (rows.length === 0) {
    return (
      <div>
        {toolbar}
        {emptyState ?? (
          <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
            No records to show.
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {toolbar}
      <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
        <Table data-admin-table>
          {caption && <caption className="sr-only">{caption}</caption>}
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {selectable && (
                <TableHead className="w-10">
                  <Checkbox
                    checked={allChecked}
                    onCheckedChange={toggleAll}
                    aria-label={someChecked ? "Select all visible rows (some selected)" : "Select all visible rows"}
                  />
                </TableHead>
              )}
              {columns.map((column) => {
                const active = sort?.key === column.key
                return (
                  <TableHead
                    key={column.key}
                    scope="col"
                    aria-sort={active ? (sort!.dir === "asc" ? "ascending" : "descending") : undefined}
                    className={cn(
                      column.align === "right" && "text-right",
                      column.align === "center" && "text-center",
                      column.headClassName,
                    )}
                  >
                    {column.sortable ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(column)}
                        className="inline-flex items-center gap-1 rounded px-1 py-0.5 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        {column.header}
                        {active ? (
                          sort!.dir === "asc" ? <ArrowUp className="size-3" aria-hidden="true" /> : <ArrowDown className="size-3" aria-hidden="true" />
                        ) : (
                          <ChevronsUpDown className="size-3 opacity-50" aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      column.header
                    )}
                  </TableHead>
                )
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((row) => {
              const id = getRowId(row)
              const checked = selected.includes(id)
              return (
                <TableRow key={id} data-state={checked ? "selected" : undefined}>
                  {selectable && (
                    <TableCell>
                      <Checkbox checked={checked} onCheckedChange={() => toggleOne(id)} aria-label={`Select row ${id}`} />
                    </TableCell>
                  )}
                  {columns.map((column) => (
                    <TableCell
                      key={column.key}
                      className={cn(
                        column.align === "right" && "text-right",
                        column.align === "center" && "text-center",
                        column.cellClassName,
                      )}
                    >
                      {column.cell(row)}
                    </TableCell>
                  ))}
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
      {pageSize > 0 && pageCount > 1 && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Page {safePage + 1} of {pageCount} · {sorted.length} rows
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPage((value) => Math.max(0, value - 1))}
              disabled={safePage === 0}
              className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))}
              disabled={safePage === pageCount - 1}
              className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
