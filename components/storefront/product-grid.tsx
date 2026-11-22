"use client"

import { useState, useMemo, useEffect } from "react"
import type { Product } from "@/types"
import { ProductCard } from "@/components/storefront/product-card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { LayoutGrid, List, X, GitCompareArrows, Star } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { SORT_OPTIONS, getSortLabel, type ActiveChip } from "@/lib/filters"
import { useCurrency } from "@/components/currency-provider"
const getDiscountPercent = (price: number, salePrice: number) => Math.round(((price - salePrice) / price) * 100)

interface ProductGridProps {
  products: Product[]
  totalCount?: number
  defaultView?: "grid" | "list"
  activeChips?: ActiveChip[]
  onRemoveChip?: (chip: ActiveChip) => void
  onClearAll?: () => void
  sortValue?: string
  onSortChange?: (value: string) => void
  /** Hide the sort control (used when mobile bottom bar owns sort) */
  hideSortOnMobile?: boolean
}

const ITEMS_PER_PAGE = 24

const VIEW_STORAGE_KEY = "plp-view-mode"

function getStoredView(): "grid" | "list" | null {
  if (typeof window === "undefined") return null
  try {
    const v = localStorage.getItem(VIEW_STORAGE_KEY)
    if (v === "grid" || v === "list") return v
  } catch {
    // ignore
  }
  return null
}

export function ProductGrid({
  products,
  totalCount,
  defaultView = "grid",
  activeChips = [],
  onRemoveChip,
  onClearAll,
  sortValue,
  onSortChange,
  hideSortOnMobile = false,
}: ProductGridProps) {
  const { formatUsdCents } = useCurrency()
  // View toggle with localStorage persistence
  const [view, setView] = useState<"grid" | "list">(defaultView)
  const [currentPage, setCurrentPage] = useState(1)
  const [compareSelected, setCompareSelected] = useState<string[]>([])
  const [compareOpen, setCompareOpen] = useState(false)

  // Hydrate from localStorage on mount
  useEffect(() => {
    const stored = getStoredView()
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the saved view from localStorage after mount
    if (stored) setView(stored)
  }, [])

  // Persist view changes
  function handleViewChange(v: "grid" | "list") {
    setView(v)
    try { localStorage.setItem(VIEW_STORAGE_KEY, v) } catch { /* ignore */ }
  }

  // Sort is handled externally via the hook, but we also support internal sort for
  // backward-compat with the /products page. If sortValue is provided, use external sort.
  const [internalSort, setInternalSort] = useState("popular")
  const effectiveSort = sortValue ?? internalSort

  const sorted = useMemo(() => {
    // If sort is handled externally (sortValue + products already sorted), just pass through
    if (sortValue !== undefined) return products
    // Otherwise sort internally
    return [...products].sort((a, b) => {
      switch (internalSort) {
        case "price-asc": return (a.salePrice ?? a.price) - (b.salePrice ?? b.price)
        case "price-desc": return (b.salePrice ?? b.price) - (a.salePrice ?? a.price)
        case "newest": return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        case "rating": return b.rating - a.rating
        default: return b.reviewCount - a.reviewCount
      }
    })
  }, [products, sortValue, internalSort])

  const totalPages = Math.ceil(sorted.length / ITEMS_PER_PAGE)
  const displayed = sorted.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE)

  // Reset to page 1 when products change
  // eslint-disable-next-line react-hooks/set-state-in-effect -- go back to page 1 when the product list changes
  useEffect(() => { setCurrentPage(1) }, [products.length])

  function handleCompareToggle(productId: string) {
    setCompareSelected((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : prev.length < 4 ? [...prev, productId] : prev
    )
  }

  function handleSortChange(v: string | null) {
    if (!v) return
    if (onSortChange) {
      onSortChange(v)
    } else {
      setInternalSort(v)
    }
    setCurrentPage(1)
  }

  const displayCount = totalCount ?? products.length

  return (
    <div className="flex flex-col gap-4">
      {/* Applied filter chips */}
      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 overflow-x-auto scrollbar-none lg:overflow-visible">
          {activeChips.map((chip) => (
            <Badge
              key={`${chip.type}-${chip.value}`}
              variant="secondary"
              className="shrink-0 gap-1.5 rounded-full pr-1"
            >
              {chip.label}
              <button
                onClick={() => onRemoveChip?.(chip)}
                className="ml-0.5 rounded-full p-0.5 hover:bg-muted-foreground/20 transition-colors"
                aria-label={`Remove ${chip.label} filter`}
              >
                <X className="size-3" />
              </button>
            </Badge>
          ))}
          <button
            onClick={onClearAll}
            className="shrink-0 text-xs font-medium text-primary hover:underline"
          >
            Clear all
          </button>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Showing {displayed.length} of {displayCount} product{displayCount !== 1 ? "s" : ""}
        </p>
        <div className={cn("flex items-center gap-2", hideSortOnMobile && "hidden lg:flex")}>
          <span className="text-sm text-muted-foreground whitespace-nowrap">Sort by:</span>
          <Select value={effectiveSort} onValueChange={handleSortChange}>
            <SelectTrigger className="w-48">
              <SelectValue>{getSortLabel(effectiveSort)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {SORT_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex rounded-xl border border-border">
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant={view === "grid" ? "secondary" : "ghost"}
                    size="icon"
                    className="rounded-r-none"
                    onClick={() => handleViewChange("grid")}
                    aria-label="Grid view"
                  >
                    <LayoutGrid className="size-4" />
                  </Button>
                }
              />
              <TooltipContent>Grid view</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant={view === "list" ? "secondary" : "ghost"}
                    size="icon"
                    className="rounded-l-none"
                    onClick={() => handleViewChange("list")}
                    aria-label="List view"
                  >
                    <List className="size-4" />
                  </Button>
                }
              />
              <TooltipContent>List view</TooltipContent>
            </Tooltip>
          </div>
        </div>
      </div>

      {displayed.length === 0 ? (
        <div className="py-16 text-center">
          <p className="text-lg text-muted-foreground">No products match your filters.</p>
          {onClearAll && (
            <Button variant="outline" className="mt-4" onClick={onClearAll}>
              Clear all filters
            </Button>
          )}
        </div>
      ) : view === "grid" ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
          {displayed.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              view="grid"
              showCompare
              isCompareSelected={compareSelected.includes(product.id)}
              onCompareToggle={handleCompareToggle}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {displayed.map((product) => (
            <ProductCard key={product.id} product={product} view="list" />
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-4">
          <Button
            variant="outline"
            size="sm"
            disabled={currentPage === 1}
            onClick={() => setCurrentPage((p) => p - 1)}
          >
            Previous
          </Button>
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
            <Button
              key={page}
              variant={page === currentPage ? "default" : "outline"}
              size="sm"
              className="size-9"
              onClick={() => setCurrentPage(page)}
            >
              {page}
            </Button>
          ))}
          <Button
            variant="outline"
            size="sm"
            disabled={currentPage === totalPages}
            onClick={() => setCurrentPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      )}

      {/* Floating compare bar + real comparison dialog */}
      {compareSelected.length >= 2 && (
        <div className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background/95 backdrop-blur supports-backdrop-filter:bg-background/80 shadow-lg animate-fade-in-up">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <Badge variant="secondary" className="text-sm font-semibold">
                {compareSelected.length}
              </Badge>
              <span className="text-sm font-medium text-foreground">
                product{compareSelected.length !== 1 ? "s" : ""} selected
              </span>
              <button
                onClick={() => setCompareSelected([])}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                Clear
              </button>
            </div>
            <Button size="sm" onClick={() => setCompareOpen(true)}>
              <GitCompareArrows className="mr-2 size-4" />
              Compare
            </Button>
          </div>
        </div>
      )}

      <Dialog open={compareOpen} onOpenChange={setCompareOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Product comparison</DialogTitle>
          </DialogHeader>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr>
                  <th className="p-2 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground">&nbsp;</th>
                  {products.filter((p) => compareSelected.includes(p.id)).map((p) => (
                    <th key={p.id} className="p-2 text-left align-top">
                      <Link href={`/products/${p.slug}`} onClick={() => setCompareOpen(false)} className="group block">
                        <div className="relative mb-2 h-28 w-20 overflow-hidden rounded-lg bg-muted">
                          <Image src={p.image} alt={p.name} fill sizes="80px" className="object-cover" />
                        </div>
                        <span className="font-medium text-foreground group-hover:underline">{p.name}</span>
                      </Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {([
                  ["Brand", (p: (typeof products)[number]) => p.brand],
                  ["Price", (p: (typeof products)[number]) => {
                    const eff = p.salePrice ?? p.price
                    return p.salePrice ? `${formatUsdCents(Math.round(eff * 100))} (was ${formatUsdCents(Math.round(p.price * 100))})` : formatUsdCents(Math.round(p.price * 100))
                  }],
                  ["Discount", (p: (typeof products)[number]) => (p.salePrice ? `-${getDiscountPercent(p.price, p.salePrice)}%` : "—")],
                  ["Rating", (p: (typeof products)[number]) => `${p.rating.toFixed(1)} ★ (${p.reviewCount})`],
                  ["Category", (p: (typeof products)[number]) => p.subcategory ? `${p.category} · ${p.subcategory}` : p.category],
                ] as Array<[string, (p: (typeof products)[number]) => string]>).map(([label, render]) => (
                  <tr key={label} className="border-t border-border">
                    <th className="p-2 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</th>
                    {products.filter((p) => compareSelected.includes(p.id)).map((p) => (
                      <td key={p.id} className="p-2 text-foreground">{render(p)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
