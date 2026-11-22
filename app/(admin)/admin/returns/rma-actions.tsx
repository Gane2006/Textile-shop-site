"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { apiFetch, ApiError } from "@/lib/client-api"

async function transition(rmaCode: string, body: Record<string, unknown>) {
  return apiFetch<{ ok: boolean }>(`/api/admin/returns/${rmaCode}`, { method: "POST", body })
}

export function RmaActions({ rmaCode, status }: { rmaCode: string; status: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [denying, setDenying] = useState(false)
  const [note, setNote] = useState("")

  async function run(action: string, extra?: Record<string, unknown>) {
    setBusy(action)
    try {
      await transition(rmaCode, { action, ...extra })
      toast.success(`RMA ${action}${action === "receive" ? "d" : ""} — done`)
      setDenying(false)
      setNote("")
      router.refresh()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Action failed")
    } finally {
      setBusy(null)
    }
  }

  if (status === "requested" || status === "approved" || status === "in_transit" || status === "received") {
    return (
      <div className="flex shrink-0 flex-col items-end gap-2">
        {status === "requested" && <Button size="sm" onClick={() => run("approve")} disabled={busy !== null}>{busy === "approve" ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : null}Approve</Button>}
        {(status === "approved" || status === "in_transit") && <Button size="sm" variant="outline" onClick={() => run("receive")} disabled={busy !== null}>{busy === "receive" ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : null}Mark received</Button>}
        {status === "received" && <Button size="sm" onClick={() => run("complete")} disabled={busy !== null}>{busy === "complete" ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : null}Complete{status === "received" ? " (refund / ship exchange)" : ""}</Button>}
        {(status === "requested" || status === "approved") && !denying && (
          <button onClick={() => setDenying(true)} className="text-xs text-muted-foreground transition-colors hover:text-destructive">Deny…</button>
        )}
        {denying && (
          <form onSubmit={(e) => { e.preventDefault(); run("deny", { note }) }} className="flex w-64 flex-col gap-1.5">
            <Input autoFocus placeholder="Reason for denial (shown in CRM)" value={note} onChange={(e) => setNote(e.target.value)} minLength={3} required disabled={busy !== null} className="h-8 text-xs" />
            <div className="flex justify-end gap-1.5">
              <button type="button" onClick={() => setDenying(false)} className="text-xs text-muted-foreground hover:text-foreground">Cancel</button>
              <Button type="submit" size="sm" variant="destructive" className="h-7" disabled={busy !== null || note.trim().length < 3}>{busy === "deny" ? <Loader2 className="size-3.5 animate-spin" /> : "Deny RMA"}</Button>
            </div>
          </form>
        )}
      </div>
    )
  }

  return <span className="shrink-0 text-[10px] font-medium uppercase text-muted-foreground">closed</span>
}
