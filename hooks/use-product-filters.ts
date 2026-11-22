"use client"

import { useCallback, useRef } from "react"
import { useSearchParams, useRouter, usePathname } from "next/navigation"
import {
  paramsToFilters,
  filtersToParams,
  emptyFilters,
  type FilterState,
  type ActiveChip,
} from "@/lib/filters"

// Client hook: URL state only. Filter/facet computation happens on the server
// (see app/(storefront)/products + lib/filters.ts). Exported API preserved for
// the existing filter sidebar / mobile sheets.
export function useProductFiltersUrl() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const filters = paramsToFilters(searchParams)

  const priceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const setFilters = useCallback(
    (next: FilterState | ((prev: FilterState) => FilterState)) => {
      const resolved = typeof next === "function" ? next(paramsToFilters(searchParams)) : next
      const params = filtersToParams(resolved)
      const qs = params.toString()
      router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false })
    },
    [router, pathname, searchParams]
  )

  const toggleFilter = useCallback(
    (key: "sizes" | "categories" | "brands" | "colours", value: string) => {
      setFilters((prev) => {
        const arr = prev[key] as string[]
        const nextArr = arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value]
        return { ...prev, [key]: nextArr }
      })
    },
    [setFilters]
  )

  const setDiscount = useCallback((value: number | null) => {
    setFilters((prev) => ({ ...prev, discount: prev.discount === value ? null : value }))
  }, [setFilters])

  const setRating = useCallback((value: number | null) => {
    setFilters((prev) => ({ ...prev, rating: prev.rating === value ? null : value }))
  }, [setFilters])

  const setPriceRange = useCallback((range: [number, number] | null) => {
    if (priceTimerRef.current) clearTimeout(priceTimerRef.current)
    priceTimerRef.current = setTimeout(() => {
      setFilters((prev) => ({ ...prev, priceRange: range }))
    }, 300)
  }, [setFilters])

  const setPriceRangeImmediate = useCallback((range: [number, number] | null) => {
    setFilters((prev) => ({ ...prev, priceRange: range }))
  }, [setFilters])

  const setSort = useCallback((sort: string) => {
    setFilters((prev) => ({ ...prev, sort }))
  }, [setFilters])

  const removeChip = useCallback((chip: ActiveChip) => {
    setFilters((prev) => {
      const next = { ...prev }
      switch (chip.type) {
        case "sizes":
          next.sizes = prev.sizes.filter((v) => v !== chip.value); break
        case "categories":
          next.categories = prev.categories.filter((v) => v !== chip.value); break
        case "priceRange":
          next.priceRange = null; break
        case "brands":
          next.brands = prev.brands.filter((v) => v !== chip.value); break
        case "colours":
          next.colours = prev.colours.filter((v) => v !== chip.value); break
        case "discount":
          next.discount = null; break
        case "rating":
          next.rating = null; break
      }
      return next
    })
  }, [setFilters])

  const clearAll = useCallback(() => {
    setFilters((prev) => ({ ...emptyFilters, sort: prev.sort }))
  }, [setFilters])

  return {
    filters,
    setFilters,
    toggleFilter,
    setDiscount,
    setRating,
    setPriceRange,
    setPriceRangeImmediate,
    setSort,
    removeChip,
    clearAll,
  }
}
