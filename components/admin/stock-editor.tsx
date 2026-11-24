"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Check, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { apiFetch, ApiError } from "@/lib/client-api"
import { cn } from "@/lib/utils"
import { Input } from "@/components/ui/input"

export function StockEditor({
  productId,
  variantId,
  label,
  stock,
  compact = false,
}: {
  productId: string
  variantId?: string
  label?: string
  stock: number
  compact?: boolean
}) {
  const router = useRouter()
  const [value, setValue] = React.useState(String(stock))
  const [saving, setSaving] = React.useState(false)
  const [saved, setSaved] = React.useState(false)
  const [previousStock, setPreviousStock] = React.useState(stock)
  const inputId = React.useId()

  // React-sanctioned render-time sync after a server refresh.
  if (previousStock !== stock) {
    setPreviousStock(stock)
    setValue(String(stock))
  }

  async function commit() {
    const next = Number(value)
    if (!Number.isInteger(next) || next < 0 || next > 1_000_000) {
      toast.error("Stock must be a whole number between 0 and 1,000,000")
      setValue(String(stock))
      return
    }
    if (next === stock) return

    setSaving(true)
    setValue(String(next)) // optimistic display
    try {
      await apiFetch("/api/admin/products/stock", {
        method: "PATCH",
        body: { productId, variantId, stock: next },
      })
      setSaved(true)
      setTimeout(() => setSaved(false), 1500)
      toast.success(`${label ?? "Stock"} set to ${next}`)
      router.refresh()
    } catch (error) {
      setValue(String(stock)) // roll back
      toast.error(error instanceof ApiError ? error.message : "Could not save stock")
    } finally {
      setSaving(false)
    }
  }

  return (
    <label htmlFor={inputId} className={cn("inline-flex items-center gap-1.5", compact && "gap-1")}>
      {label && !compact && <span className="text-[11px] text-muted-foreground">{label}</span>}
      <span className="relative inline-flex items-center">
        <Input
          id={inputId}
          value={value}
          inputMode="numeric"
          pattern="[0-9]*"
          aria-label={label ? `Stock for ${label}` : "Product stock"}
          onChange={(event) => setValue(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur()
            if (event.key === "Escape") {
              setValue(String(stock))
              event.currentTarget.blur()
            }
          }}
          disabled={saving}
          data-admin-number
          className={cn("h-8 w-20 text-right tabular-nums", compact && "h-7 w-16 text-xs")}
        />
        <span className="pointer-events-none absolute right-2 flex items-center">
          {saving ? (
            <Loader2 className="size-3 animate-spin text-muted-foreground" aria-hidden="true" />
          ) : saved ? (
            <Check className="size-3 text-success" aria-hidden="true" />
          ) : null}
        </span>
      </span>
    </label>
  )
}
