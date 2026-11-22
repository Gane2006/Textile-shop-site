"use client"

import { useState, useCallback } from "react"
import { ProductGrid } from "@/components/storefront/product-grid"
import { ProductFilters } from "@/components/storefront/product-filters"
import { MobileFilterBar, SortSheet, FilterSheet } from "@/components/storefront/filter-sheet"
import { useProductFiltersUrl } from "@/hooks/use-product-filters"
import type { CatalogProduct } from "@/lib/repositories/catalog"
import type { FilterState, FacetCounts, ActiveChip } from "@/lib/filters"

// Client island: renders the server-computed view model and syncs URL state.
// No filtering happens here except the mobile sheet's pending preview.

interface CatalogBrowserViewProps {
  products: CatalogProduct[]
  totalCount: number
  allProducts: CatalogProduct[]
  filters: FilterState
  facets: FacetCounts
  chips: ActiveChip[]
  hasFilters: boolean
  filterCount: number
}

export function CatalogBrowserView({
  products,
  totalCount,
  allProducts,
  filters,
  facets,
  chips,
  hasFilters,
  filterCount,
}: CatalogBrowserViewProps) {
  const {
    setFilters,
    toggleFilter,
    setDiscount,
    setRating,
    setPriceRange,
    setSort,
    removeChip,
    clearAll,
  } = useProductFiltersUrl()

  const [sortSheetOpen, setSortSheetOpen] = useState(false)
  const [filterSheetOpen, setFilterSheetOpen] = useState(false)

  const handleApplyMobileFilters = useCallback(
    (pending: FilterState) => setFilters(pending),
    [setFilters]
  )

  return (
    <div className="flex gap-8">
      {/* Desktop sidebar filters */}
      <aside className="hidden w-[260px] shrink-0 lg:block lg:sticky lg:top-20 lg:self-start lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:pr-2 scrollbar-thin">
        <ProductFilters
          filters={filters}
          facets={facets}
          onToggleFilter={toggleFilter}
          onSetDiscount={setDiscount}
          onSetRating={setRating}
          onSetPriceRange={setPriceRange}
          onClearAll={clearAll}
          hasFilters={hasFilters}
        />
      </aside>

      <div className="flex-1 min-w-0 pb-16 lg:pb-0">
        <ProductGrid
          products={products}
          totalCount={totalCount}
          activeChips={chips}
          onRemoveChip={removeChip}
          onClearAll={clearAll}
          sortValue={filters.sort}
          onSortChange={setSort}
          hideSortOnMobile
        />
      </div>

      {/* Mobile bottom bar */}
      <MobileFilterBar
        filterCount={filterCount}
        onSortOpen={() => setSortSheetOpen(true)}
        onFilterOpen={() => setFilterSheetOpen(true)}
      />
      <SortSheet
        open={sortSheetOpen}
        onOpenChange={setSortSheetOpen}
        currentSort={filters.sort}
        onSortChange={setSort}
      />
      <FilterSheet
        open={filterSheetOpen}
        onOpenChange={setFilterSheetOpen}
        currentFilters={filters}
        onApplyFilters={handleApplyMobileFilters}
        allProducts={allProducts}
      />
    </div>
  )
}
