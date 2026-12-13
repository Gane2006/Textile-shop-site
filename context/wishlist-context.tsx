"use client"

import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from "react"
import { toast } from "sonner"
import { apiFetch, ApiError } from "@/lib/client-api"
import type { CatalogProduct } from "@/lib/repositories/catalog"

// Server-owned wishlist (guest via signed cookie, merged into the account on sign-in).

export interface WishlistItem {
  product: CatalogProduct
  addedAt: string
  previousPriceCents: number | null
}

interface WishlistContextValue {
  items: WishlistItem[]
  count: number
  loading: boolean
  isInWishlist: (productId: string) => boolean
  toggle: (product: { id: string }) => Promise<void>
  remove: (productId: string) => Promise<void>
}

const WishlistContext = createContext<WishlistContextValue | null>(null)

export function WishlistProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<WishlistItem[]>([])
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      const data = await apiFetch<{ items: Array<{ addedAt: string; product: CatalogProduct; previousPriceCents: number | null }> }>("/api/wishlist")
      setItems(data.items.map((i) => ({ product: i.product, addedAt: i.addedAt, previousPriceCents: i.previousPriceCents })))
    } catch {
      // keep prior state; wishlist is non-critical
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(refresh)
  }, [refresh])

  const isInWishlist = useCallback((productId: string) => items.some((i) => i.product.id === productId), [items])

  const toggle = useCallback(async (product: { id: string }) => {
    const exists = items.some((i) => i.product.id === product.id)
    // optimistic
    setItems((prev) => (exists ? prev.filter((i) => i.product.id !== product.id) : prev))
    try {
      if (exists) {
        await apiFetch(`/api/wishlist/${product.id}`, { method: "DELETE" })
      } else {
        await apiFetch("/api/wishlist", { body: { productId: product.id } })
      }
      await refresh()
    } catch (error) {
      if (error instanceof ApiError) toast.error(error.message)
      await refresh() // revert to server truth
    }
  }, [items, refresh])

  const remove = useCallback(async (productId: string) => {
    setItems((prev) => prev.filter((i) => i.product.id !== productId))
    try {
      await apiFetch(`/api/wishlist/${productId}`, { method: "DELETE" })
    } catch {
      await refresh()
    }
  }, [refresh])

  return (
    <WishlistContext.Provider value={{ items, count: items.length, loading, isInWishlist, toggle, remove }}>
      {children}
    </WishlistContext.Provider>
  )
}

export function useWishlist() {
  const ctx = useContext(WishlistContext)
  if (!ctx) throw new Error("useWishlist must be used within WishlistProvider")
  return ctx
}
