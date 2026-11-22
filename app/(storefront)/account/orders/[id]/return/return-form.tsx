"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Loader2, ShieldCheck } from "lucide-react"
import { toast } from "sonner"
import { apiFetch, ApiError } from "@/lib/client-api"
import { useCurrency } from "@/components/currency-provider"

interface OrderItemRow {
  id: string
  name: string
  variantLabel: string
  quantity: number
  unitPriceCents: number
  productId: string | null
}
interface ExchangeVariant {
  id: string
  productId: string
  value: string
  stock: number
}

const REASONS = [
  { value: "doesnt-fit", label: "Doesn't fit" },
  { value: "wrong-item", label: "Wrong item received" },
  { value: "damaged", label: "Damaged or defective" },
  { value: "changed-mind", label: "Changed my mind" },
  { value: "quality", label: "Quality issue" },
  { value: "other", label: "Other" },
]

export function ReturnRequestForm({
  orderNumber,
  fitGuarantee,
  items,
  exchangeVariants,
  hasOpenRequest,
}: {
  orderNumber: string
  fitGuarantee: boolean
  items: OrderItemRow[]
  exchangeVariants: ExchangeVariant[]
  hasOpenRequest: boolean
}) {
  const router = useRouter()
  const { formatUsdCents } = useCurrency()
  const [type, setType] = useState<"return" | "exchange">("exchange")
  const [reason, setReason] = useState("doesnt-fit")
  const [details, setDetails] = useState("")
  const [selected, setSelected] = useState<Record<string, number>>({})
  const [exchangeTargets, setExchangeTargets] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const selectedCount = Object.values(selected).filter((q) => q > 0).length

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (selectedCount === 0) {
      setError("Select at least one item.")
      return
    }
    if (type === "exchange") {
      for (const [itemId, qty] of Object.entries(selected)) {
        if (qty > 0 && !exchangeTargets[itemId]) {
          setError("Choose a replacement size for each selected item.")
          return
        }
      }
    }
    setSubmitting(true)
    setError(null)
    try {
      const res = await apiFetch<{ rmaCode: string }>("/api/returns", {
        method: "POST",
        body: {
          orderNumber,
          type,
          reason,
          details,
          items: Object.entries(selected)
            .filter(([, qty]) => qty > 0)
            .map(([orderItemId, quantity]) => ({
              orderItemId,
              quantity,
              ...(type === "exchange" ? { exchangeToVariantId: exchangeTargets[orderItemId] } : {}),
            })),
        },
      })
      toast.success("Request registered", { description: `${res.rmaCode} — we emailed you the details.` })
      router.push("/account/orders")
      router.refresh()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not register the request. Please try again.")
      setSubmitting(false)
    }
  }

  if (hasOpenRequest) {
    return (
      <Card className="mt-6">
        <CardContent className="pt-6 text-sm text-muted-foreground">
          This order already has an open return/exchange. Track it from the order detail page.
          <div className="mt-4"><Button variant="outline" render={<Link href="/account/orders" />}>Back to orders</Button></div>
        </CardContent>
      </Card>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-5">
      {/* Type + reason */}
      <Card>
        <CardContent className="flex flex-col gap-4 pt-6">
          <div className="grid grid-cols-2 gap-2">
            {(["exchange", "return"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                aria-pressed={type === t}
                className={`rounded-lg border p-3 text-sm font-medium capitalize transition-colors ${type === t ? "border-primary bg-primary/5 text-primary" : "border-border text-muted-foreground hover:border-foreground/20"}`}
              >
                {t === "exchange" ? "Exchange size" : "Return for refund"}
              </button>
            ))}
          </div>
          {fitGuarantee && reason === "doesnt-fit" && type === "exchange" && (
            <p className="flex items-center gap-2 rounded-lg bg-primary/5 px-3 py-2 text-xs font-medium text-primary">
              <ShieldCheck className="size-4 shrink-0" /> Fit Guarantee applies — this exchange ships free both ways.
            </p>
          )}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="reason" className="text-xs font-medium text-muted-foreground">Reason</label>
            <Select value={reason} onValueChange={(v) => setReason(v ?? "doesnt-fit")}>
              <SelectTrigger id="reason"><SelectValue /></SelectTrigger>
              <SelectContent>
                {REASONS.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="details" className="text-xs font-medium text-muted-foreground">Details (optional)</label>
            <Textarea id="details" rows={3} maxLength={2000} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Where does it sit wrong — chest, waist, length?" />
          </div>
        </CardContent>
      </Card>

      {/* Items */}
      <Card>
        <CardContent className="pt-6">
          <h3 className="text-sm font-semibold text-foreground">Which items?</h3>
          <ul className="mt-3 flex flex-col divide-y divide-border">
            {items.map((item) => {
              const qty = selected[item.id] ?? 0
              const targets = exchangeVariants.filter((v) => v.productId === item.productId && v.value !== item.variantLabel)
              return (
                <li key={item.id} className="flex flex-col gap-2 py-3">
                  <div className="flex items-center gap-3">
                    <Checkbox
                      id={`item-${item.id}`}
                      checked={qty > 0}
                      onCheckedChange={(v) => setSelected((s) => ({ ...s, [item.id]: v === true ? 1 : 0 }))}
                      aria-label={`Select ${item.name}`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-1 text-sm font-medium text-foreground">{item.name}</p>
                      <p className="text-xs text-muted-foreground">{item.variantLabel ? `Size: ${item.variantLabel} · ` : ""}{formatUsdCents(item.unitPriceCents)} each</p>
                    </div>
                    {qty > 0 && (
                      <Select value={String(qty)} onValueChange={(v) => setSelected((s) => ({ ...s, [item.id]: Number(v) }))}>
                        <SelectTrigger className="h-8 w-20" aria-label="Quantity"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {Array.from({ length: item.quantity }, (_, i) => i + 1).map((n) => (
                            <SelectItem key={n} value={String(n)}>Qty {n}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                  {type === "exchange" && qty > 0 && (
                    <div className="ml-8 flex items-center gap-2">
                      <label className="text-xs font-medium text-muted-foreground" htmlFor={`target-${item.id}`}>Exchange to size</label>
                      <Select value={exchangeTargets[item.id] ?? ""} onValueChange={(v) => setExchangeTargets((s) => ({ ...s, [item.id]: v ?? "" }))}>
                        <SelectTrigger id={`target-${item.id}`} className="h-8 w-32"><SelectValue placeholder="Pick size" /></SelectTrigger>
                        <SelectContent>
                          {targets.map((t) => (
                            <SelectItem key={t.id} value={t.id}>{t.value} ({t.stock} left)</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </CardContent>
      </Card>

      {error && <p className="text-sm text-destructive" role="alert">{error}</p>}

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={submitting || selectedCount === 0} className="h-11">
          {submitting ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
          Submit request{selectedCount > 0 ? ` (${selectedCount} item${selectedCount === 1 ? "" : "s"})` : ""}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.back()} disabled={submitting}>Cancel</Button>
      </div>
    </form>
  )
}
