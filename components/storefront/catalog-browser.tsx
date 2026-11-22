import {
  applyFilters,
  applySorting,
  buildChips,
  computeFacets,
  paramsToFilters,
} from "@/lib/filters"
import type { CatalogProduct } from "@/lib/repositories/catalog"
import { CatalogBrowserView } from "@/components/storefront/catalog-browser-view"

// Server-side catalog browsing: parse the URL query-param contract, filter,
// sort, facet and chip on the server. The client receives a fully computed
// view model and only syncs URL state.

export interface CatalogBrowserProps {
  products: CatalogProduct[]
  title: string
  subtitle?: string
  searchParams: Record<string, string | string[] | undefined>
  headerAction?: React.ReactNode
}

function toUrlSearchParams(searchParams: Record<string, string | string[] | undefined>): URLSearchParams {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(searchParams)) {
    if (Array.isArray(value)) params.set(key, value.join(","))
    else if (value != null) params.set(key, value)
  }
  return params
}

export function CatalogBrowser({ products, title, subtitle, searchParams, headerAction }: CatalogBrowserProps) {
  const params = toUrlSearchParams(searchParams)
  const filters = paramsToFilters(params)
  const filtered = applyFilters(products, filters)
  const sorted = applySorting(filtered, filters.sort)
  const facets = computeFacets(products, filters)
  const chips = buildChips(filters)
  const hasFilters = chips.length > 0

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 animate-fade-in">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-foreground md:text-4xl">{title}</h1>
        {subtitle && <p className="mt-1 text-base text-muted-foreground">{subtitle}</p>}
        {headerAction}
        <p className="mt-1 text-sm text-muted-foreground">
          {filtered.length} product{filtered.length !== 1 ? "s" : ""}{hasFilters ? " found" : " available"}
        </p>
      </div>
      <CatalogBrowserView
        products={sorted}
        totalCount={filtered.length}
        allProducts={products}
        filters={filters}
        facets={facets}
        chips={chips}
        hasFilters={hasFilters}
        filterCount={chips.length}
      />
    </div>
  )
}
