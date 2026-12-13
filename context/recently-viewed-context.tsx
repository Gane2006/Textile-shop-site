"use client"

import { createContext, useContext, useEffect, useState, useCallback } from "react"
import type { Product } from "@/types"

// Device-local recent browsing history (localStorage). Intentionally NOT sent
// to the server — recent views are inherently per-device and low-value; keeping
// them client-side is a privacy feature, not a shortcut.

const STORAGE_KEY = "ember:recently-viewed"
const MAX_ITEMS = 8

interface RecentlyViewedContextValue {
  items: Product[]
  trackView: (product: Product) => void
  clear: () => void
}

const RecentlyViewedContext = createContext<RecentlyViewedContextValue>({
  items: [],
  trackView: () => {},
  clear: () => {},
})

export function RecentlyViewedProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Product[]>([])

  // Hydrate from localStorage after mount (SSR renders an empty rail)
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY)
        if (raw) {
          const parsed = JSON.parse(raw) as Product[]
          if (Array.isArray(parsed)) setItems(parsed.filter((p) => p && typeof p.id === "string").slice(0, MAX_ITEMS))
        }
      } catch {
        // corrupted entry — drop it
        try { localStorage.removeItem(STORAGE_KEY) } catch { /* ignore */ }
      }
    })
  }, [])

  const trackView = useCallback((product: Product) => {
    setItems((prev) => {
      const next = [product, ...prev.filter((p) => p.id !== product.id)].slice(0, MAX_ITEMS)
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)) } catch { /* storage full — ignore */ }
      return next
    })
  }, [])

  const clear = useCallback(() => {
    setItems([])
    try { localStorage.removeItem(STORAGE_KEY) } catch { /* ignore */ }
  }, [])

  return (
    <RecentlyViewedContext value={{ items, trackView, clear }}>
      {children}
    </RecentlyViewedContext>
  )
}

export function useRecentlyViewed() {
  return useContext(RecentlyViewedContext)
}
