"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2, UserPlus } from "lucide-react"
import { toast } from "sonner"

import { apiFetch, ApiError } from "@/lib/client-api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export function TeamGrantForm() {
  const router = useRouter()
  const [email, setEmail] = React.useState("")
  const [role, setRole] = React.useState<"staff" | "admin">("staff")
  const [busy, setBusy] = React.useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      await apiFetch("/api/admin/team", {
        method: "PATCH",
        body: { email: email.trim().toLowerCase(), role },
      })
      toast.success(`Granted ${role} access to ${email.trim().toLowerCase()}`)
      setEmail("")
      router.refresh()
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Could not grant access")
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:grid-cols-[1fr_auto_auto] sm:items-end">
      <div className="space-y-1.5">
        <Label htmlFor="grant-email">Grant access by account email</Label>
        <Input
          id="grant-email"
          type="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="name@example.com"
          autoComplete="off"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="grant-role">Role</Label>
        <select
          id="grant-role"
          value={role}
          onChange={(event) => setRole(event.target.value as "staff" | "admin")}
          className="h-9 rounded-lg border border-border bg-background px-2 text-sm"
        >
          <option value="staff">staff</option>
          <option value="admin">admin</option>
        </select>
      </div>
      <Button type="submit" disabled={busy}>
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <UserPlus aria-hidden="true" />}
        Grant access
      </Button>
      <p className="text-xs text-muted-foreground sm:col-span-3">
        The person must already have a customer account. Changing a role invalidates all of that account&apos;s active sessions.
      </p>
    </form>
  )
}
