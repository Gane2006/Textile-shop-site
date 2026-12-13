"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Input } from "@/components/ui/input"
import { Loader2, Check } from "lucide-react"
import { toast } from "sonner"
import { apiFetch, ApiError } from "@/lib/client-api"

export function StockEditor({ productId, variantId, label, stock, compact = false }: { productId: string; variantId?: string; label?: string; stock: number; compact?: boolean }) {
  const router = useRouter()
  const [value, setValue] = useState(String(stock))
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const [prevStock, setPrevStock] = useState(stock)
  if (stock !== prevStock) {
    setPrevStock(stock)
    setValue(String(stock))
  }

  async function commit() {
    const n = Number(value)
    if (!Number.isInteger(n) || n < 0 || n === stock) { setValue(String(stock)); return }
    setSaving(true)
    try {
      await apiFetch("/api/admin/products/stock", { method: "PATCH", body: { productId, variantId, stock: n } })
      setSaved(true)
      setTimeout(() => setSaved(false), 1500)
      router.refresh()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not save stock")
      setValue(String(stock))
    } finally {
      setSaving(false)
    }
  }

  return (
    <label className={compact ? "flex flex-col gap-0.5" : "flex shrink-0 items-center gap-2"}>
      <span className={compact ? "text-[10px] font-medium uppercase text-muted-foreground" : "hidden"}>{label}</span>
      <span className="relative">
        <Input
          type="number"
          min={0}
          inputMode="numeric"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur() }}
          disabled={saving}
          aria-label={label ?? "Product stock"}
          className={compact ? "h-7 w-16 pr-6 text-center text-xs" : "h-9 w-24 text-center"}
        />
        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2">
          {saving ? <Loader2 className="size-3.5 animate-spin text-muted-foreground" /> : saved ? <Check className="size-3.5 text-chart-2" /> : null}
        </span>
      </span>
      {!compact && <span className="text-xs text-muted-foreground">units</span>}
    </label>
  )
}
