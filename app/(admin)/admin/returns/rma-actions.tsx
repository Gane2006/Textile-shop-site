"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Check, CircleCheck, Loader2, PackageCheck, Receipt, Truck, X } from "lucide-react"
import { toast } from "sonner"

import { apiFetch, ApiError } from "@/lib/client-api"
import { formatMoney } from "@/lib/money"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

type RmaLine = { name: string; quantity: number; reason: string }

const ACTION_LABEL: Record<string, string> = {
  approve: "Approve request",
  receive: "Mark as received",
  complete: "Complete (refund / ship exchange)",
  deny: "Deny request",
}

export function RmaActions({
  rmaCode,
  status,
  lines,
  refundCents,
  currency,
}: {
  rmaCode: string
  status: string
  lines: RmaLine[]
  refundCents: number
  currency: string
}) {
  const router = useRouter()
  const [pending, setPending] = React.useState<string | null>(null)
  const [note, setNote] = React.useState("")
  const [busy, setBusy] = React.useState(false)

  const available =
    status === "requested"
      ? ["approve", "deny"]
      : status === "approved" || status === "in_transit"
        ? ["receive", "deny"]
        : status === "received"
          ? ["complete"]
          : []

  async function submit() {
    if (!pending) return
    setBusy(true)
    try {
      await apiFetch(`/api/admin/returns/${rmaCode}`, {
        method: "POST",
        body: { action: pending, note: note.trim() },
      })
      toast.success("Return updated", { description: `Your note was recorded on ${rmaCode}.` })
      setPending(null)
      setNote("")
      router.refresh()
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Could not update this return")
    } finally {
      setBusy(false)
    }
  }

  if (available.length === 0) {
    return <p className="text-xs text-muted-foreground">Closed — no further staff action is available.</p>
  }

  return (
    <div className="mt-4 border-t border-border pt-3">
      {!pending ? (
        <div className="flex flex-wrap gap-2">
          {available.map((action) => (
            <Button
              key={action}
              size="sm"
              variant={action === "deny" ? "destructive" : action === "complete" ? "default" : "outline"}
              onClick={() => {
                setPending(action)
                setNote("")
              }}
            >
              {action === "approve" && <Check aria-hidden="true" />}
              {action === "receive" && <PackageCheck aria-hidden="true" />}
              {action === "complete" && <Receipt aria-hidden="true" />}
              {action === "deny" && <X aria-hidden="true" />}
              {ACTION_LABEL[action]}
            </Button>
          ))}
        </div>
      ) : (
        <div className="rounded-lg bg-muted/50 p-3">
          <p className="text-sm font-medium">Review {ACTION_LABEL[pending]?.toLowerCase()}</p>
          <ul className="mt-2 space-y-1.5 border-y border-border py-2">
            {lines.map((line, index) => (
              <li key={`${line.name}-${index}`} className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                <span className="min-w-0 flex-1 truncate">{line.name} <span className="text-muted-foreground">· {line.reason}</span></span>
                <span data-admin-number className="font-semibold">×{line.quantity}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-muted-foreground">Refund held for this RMA</span>
            <span>
              <span data-admin-number className="font-medium">{formatMoney(refundCents, currency)}</span>
              <span data-admin-mono className="ml-2 text-[10px] text-muted-foreground">{refundCents} cents</span>
            </span>
          </p>
          <div className="mt-3 space-y-1.5">
            <Label htmlFor={`rma-note-${rmaCode}`}>Staff note (reason for this decision)</Label>
            <Input
              id={`rma-note-${rmaCode}`}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="e.g. Approved after reviewing photos"
              maxLength={500}
              autoFocus
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant={pending === "deny" ? "destructive" : "default"} onClick={submit} disabled={busy || note.trim().length < 3}>
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <CircleCheck className="size-4" aria-hidden="true" />}
              Confirm {ACTION_LABEL[pending]?.toLowerCase()}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setPending(null)} disabled={busy}>
              Cancel
            </Button>
          </div>
          {pending === "complete" && (
            <p className="mt-2 flex items-center gap-1 text-[11px] text-muted-foreground">
              <Truck className="size-3" aria-hidden="true" />
              Completing refunds the amount above or ships the approved exchange and records a FitOutcome.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
