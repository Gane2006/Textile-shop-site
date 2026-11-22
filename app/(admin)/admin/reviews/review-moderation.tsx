"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Loader2, Check, X, Undo2 } from "lucide-react"
import { toast } from "sonner"
import { apiFetch, ApiError } from "@/lib/client-api"

export function ReviewModeration({ reviewId, status }: { reviewId: string; status: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function setStatus(next: "approved" | "pending" | "rejected") {
    setBusy(true)
    try {
      await apiFetch("/api/admin/reviews", { method: "PATCH", body: { reviewId, status: next } })
      toast.success(next === "approved" ? "Review published" : next === "rejected" ? "Review rejected" : "Moved back to pending")
      router.refresh()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Action failed")
    } finally {
      setBusy(false)
    }
  }

  if (busy) return <div className="flex size-8 items-center justify-center"><Loader2 className="size-4 animate-spin text-muted-foreground" /></div>

  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {status !== "approved" && (
        <Button size="sm" variant="outline" className="h-8 text-chart-2 hover:text-chart-2" onClick={() => setStatus("approved")} title="Approve">
          <Check className="mr-1 size-4" /> Approve
        </Button>
      )}
      {status !== "rejected" && (
        <Button size="sm" variant="ghost" className="h-8 text-muted-foreground hover:text-destructive" onClick={() => setStatus("rejected")} title="Reject">
          <X className="size-4" />
        </Button>
      )}
      {status !== "pending" && (
        <Button size="sm" variant="ghost" className="h-8 text-muted-foreground" onClick={() => setStatus("pending")} title="Move back to pending">
          <Undo2 className="size-4" />
        </Button>
      )}
    </div>
  )
}
