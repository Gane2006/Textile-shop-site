"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { apiFetch, ApiError } from "@/lib/client-api"

const STATUSES = ["pending", "processing", "shipped", "delivered", "cancelled"] as const

export function OrderStatusForm({ orderId, currentStatus, currentTracking }: { orderId: string; currentStatus: string; currentTracking: string }) {
  const router = useRouter()
  const [status, setStatus] = useState(currentStatus)
  const [tracking, setTracking] = useState(currentTracking)
  const [saving, setSaving] = useState(false)

  // Adjust state during render when the server sends fresh props (React-sanctioned pattern).
  const [prevProps, setPrevProps] = useState(`${currentStatus}|${currentTracking}`)
  const propsKey = `${currentStatus}|${currentTracking}`
  if (propsKey !== prevProps) {
    setPrevProps(propsKey)
    setStatus(currentStatus)
    setTracking(currentTracking)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (status === "cancelled" && !window.confirm("Cancel this order? Paid orders are refunded automatically when possible and stock is restocked.")) return
    setSaving(true)
    try {
      const res = await apiFetch<{ refundOutcome?: string }>("/api/admin/orders", {
        method: "PATCH",
        body: { orderId, status, trackingNumber: tracking.trim() ? tracking.trim() : undefined },
      })
      toast.success("Order updated", res.refundOutcome === "manual" ? { description: "No Stripe payment — refund manually outside the app." } : undefined)
      router.refresh()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Update failed")
    } finally {
      setSaving(false)
    }
  }

  const dirty = status !== currentStatus || tracking.trim() !== currentTracking.trim()

  return (
    <form onSubmit={submit} className="mt-3 flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="order-status" className="text-xs font-medium text-muted-foreground">Status</label>
        <Select value={status} onValueChange={(v) => setStatus(v ?? currentStatus)}>
          <SelectTrigger id="order-status"><SelectValue /></SelectTrigger>
          <SelectContent>
            {STATUSES.map((s) => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="tracking" className="text-xs font-medium text-muted-foreground">Tracking number</label>
        <Input id="tracking" value={tracking} onChange={(e) => setTracking(e.target.value)} placeholder="e.g. 1Z999AA10123456784" autoComplete="off" />
      </div>
      <Button type="submit" disabled={saving || !dirty}>
        {saving ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
        Save changes
      </Button>
    </form>
  )
}
