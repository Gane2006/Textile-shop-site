"use client"

import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from "react"
import { toast } from "sonner"
import { apiFetch, ApiError } from "@/lib/client-api"
import type { CartSnapshot, CartLineDTO, SavedLineDTO } from "@/lib/cart"
import type { SelectedVariant } from "@/lib/validators"

// Cart is server-owned. This context is a thin, optimistic client of the
// /api/cart routes — every state change round-trips the server, which is the
// only place pricing, stock and discount math happens.

interface CartContextValue {
  items: CartLineDTO[]
  savedForLater: SavedLineDTO[]
  count: number
  subtotalCents: number
  snapshot: CartSnapshot | null
  status: "loading" | "ready" | "error"
  mutating: boolean
  addItem: (input: { productId: string; quantity?: number; selectedVariants?: SelectedVariant[] }) => Promise<boolean>
  removeItem: (lineId: string) => Promise<void>
  updateQuantity: (lineId: string, quantity: number) => Promise<void>
  applyDiscount: (code: string) => Promise<void>
  removeDiscount: (code: string) => Promise<void>
  saveForLater: (lineId: string) => Promise<void>
  restoreSaved: (savedId: string) => Promise<void>
  removeSaved: (savedId: string) => Promise<void>
  refresh: () => Promise<void>
}

const CartContext = createContext<CartContextValue | null>(null)

const EMPTY: CartSnapshot = {
  cartId: null, items: [], savedForLater: [], count: 0, currency: "USD",
  subtotalCents: 0, discountCodes: [], applications: [], rejectedDiscounts: [],
  totalDiscountCents: 0, discountedSubtotalCents: 0, estimatedShippingCents: 0,
  estimatedTaxCents: 0, estimatedTaxRate: 0, estimatedTotalCents: 0, freeShippingApplied: false,
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<CartSnapshot | null>(null)
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading")
  const [mutating, setMutating] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const data = await apiFetch<CartSnapshot>("/api/cart")
      setSnapshot(data)
      setStatus("ready")
    } catch {
      setStatus("error")
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(refresh)
  }, [refresh])

  const mutate = useCallback(async (fn: () => Promise<CartSnapshot>) => {
    setMutating(true)
    try {
      const data = await fn()
      setSnapshot(data)
      setStatus("ready")
      return true
    } catch (error) {
      if (error instanceof ApiError) {
        toast.error(error.message)
      } else {
        toast.error("Something went wrong. Please try again.")
      }
      // resync with the server on failure
      refresh()
      return false
    } finally {
      setMutating(false)
    }
  }, [refresh])

  const addItem: CartContextValue["addItem"] = useCallback(async (input) => {
    return mutate(() =>
      apiFetch<CartSnapshot>("/api/cart/items", {
        body: { productId: input.productId, quantity: input.quantity ?? 1, selectedVariants: input.selectedVariants ?? [] },
      }),
    )
  }, [mutate])

  const removeItem = useCallback(async (lineId: string) => {
    await mutate(() => apiFetch<CartSnapshot>(`/api/cart/items/${lineId}`, { method: "DELETE" }))
  }, [mutate])

  const updateQuantity = useCallback(async (lineId: string, quantity: number) => {
    setSnapshot((prev) =>
      prev
        ? { ...prev, items: quantity <= 0 ? prev.items.filter((i) => i.lineId !== lineId) : prev.items.map((i) => (i.lineId === lineId ? { ...i, quantity } : i)) }
        : prev,
    )
    await mutate(() => apiFetch<CartSnapshot>(`/api/cart/items/${lineId}`, { method: "PATCH", body: { quantity } }))
  }, [mutate])

  const applyDiscount = useCallback(async (code: string) => {
    await mutate(() => apiFetch<CartSnapshot>("/api/cart/discount", { body: { code } }))
  }, [mutate])

  const removeDiscount = useCallback(async (code: string) => {
    await mutate(() => apiFetch<CartSnapshot>("/api/cart/discount", { method: "DELETE", body: { code } }))
  }, [mutate])

  const saveForLater = useCallback(async (lineId: string) => {
    await mutate(() => apiFetch<CartSnapshot>("/api/cart/saved", { body: { lineId } }))
  }, [mutate])

  const restoreSaved = useCallback(async (savedId: string) => {
    await mutate(() => apiFetch<CartSnapshot>(`/api/cart/saved/${savedId}`, { method: "POST" }))
  }, [mutate])

  const removeSaved = useCallback(async (savedId: string) => {
    await mutate(() => apiFetch<CartSnapshot>(`/api/cart/saved/${savedId}`, { method: "DELETE" }))
  }, [mutate])

  const snap = snapshot ?? EMPTY

  return (
    <CartContext.Provider
      value={{
        items: snap.items,
        savedForLater: snap.savedForLater,
        count: snap.count,
        subtotalCents: snap.subtotalCents,
        snapshot: status === "ready" ? snap : null,
        status,
        mutating,
        addItem,
        removeItem,
        updateQuantity,
        applyDiscount,
        removeDiscount,
        saveForLater,
        restoreSaved,
        removeSaved,
        refresh,
      }}
    >
      {children}
    </CartContext.Provider>
  )
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error("useCart must be used within CartProvider")
  return ctx
}
