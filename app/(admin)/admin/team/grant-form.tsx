"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Loader2, UserPlus } from "lucide-react"
import { toast } from "sonner"
import { apiFetch, ApiError } from "@/lib/client-api"

export function GrantForm() {
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [role, setRole] = useState<"staff" | "admin">("staff")
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      await apiFetch("/api/admin/team", { method: "PATCH", body: { email: email.trim().toLowerCase(), role } })
      toast.success(`Granted ${role} to ${email.trim()}`)
      setEmail("")
      router.refresh()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not grant access")
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="mt-6 rounded-xl border border-border bg-card p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground"><UserPlus className="size-4" /> Grant staff access</h3>
      <p className="mt-0.5 text-xs text-muted-foreground">The person must already have a customer account. Their existing sessions are invalidated.</p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <Input type="email" required placeholder="colleague@ember.example" value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} className="sm:max-w-xs" aria-label="Colleague's email" />
        <Select value={role} onValueChange={(v) => setRole((v as "staff" | "admin") ?? "staff")}>
          <SelectTrigger className="w-28" aria-label="Role to grant"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="staff">staff</SelectItem>
            <SelectItem value="admin">admin</SelectItem>
          </SelectContent>
        </Select>
        <Button type="submit" disabled={busy || !email.trim()}>{busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}Grant</Button>
      </div>
    </form>
  )
}
