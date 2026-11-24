"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Check, Loader2, RotateCcw, X } from "lucide-react"
import { toast } from "sonner"

import { apiFetch, ApiError } from "@/lib/client-api"
import { Button } from "@/components/ui/button"

const TARGETS = ["approved", "rejected", "pending"] as const
type Target = (typeof TARGETS)[number]

export function ReviewModeration({ reviewId, status }: { reviewId: string; status: string }) {
  const router = useRouter()
  const [busy, setBusy] = React.useState<Target | null>(null)

  async function setStatus(next: Target) {
    setBusy(next)
    try {
      await apiFetch("/api/admin/reviews", {
        method: "PATCH",
        body: { reviewId, status: next },
      })
      toast.success(`Review moved to ${next}`)
      router.refresh()
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Could not moderate this review")
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      {TARGETS.filter((target) => target !== status).map((target) => (
        <Button
          key={target}
          size="xs"
          variant={target === "approved" ? "default" : target === "rejected" ? "destructive" : "ghost"}
          onClick={() => setStatus(target)}
          disabled={busy !== null}
          aria-label={`Move review to ${target}`}
        >
          {busy === target ? (
            <Loader2 className="size-3 animate-spin" aria-hidden="true" />
          ) : target === "approved" ? (
            <Check aria-hidden="true" />
          ) : target === "rejected" ? (
            <X aria-hidden="true" />
          ) : (
            <RotateCcw aria-hidden="true" />
          )}
          {target === "pending" ? "Back to pending" : target === "approved" ? "Approve" : "Reject"}
        </Button>
      ))}
    </div>
  )
}
