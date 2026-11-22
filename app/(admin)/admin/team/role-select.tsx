"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { apiFetch, ApiError } from "@/lib/client-api"

export function RoleSelect({ customerId, role }: { customerId: string; role: "customer" | "staff" | "admin" }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function change(next: string) {
    if (next === role) return
    if (next !== "admin" && !window.confirm("Demote this user? Their sessions will be invalidated immediately.")) return
    setBusy(true)
    try {
      await apiFetch("/api/admin/team", { method: "PATCH", body: { customerId, role: next } })
      toast.success("Role updated — their sessions were invalidated")
      router.refresh()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not update role")
    } finally {
      setBusy(false)
    }
  }

  if (busy) return <Loader2 className="size-4 animate-spin text-muted-foreground" />
  return (
    <Select value={role} onValueChange={(v) => change(v ?? role)}>
      <SelectTrigger className="h-8 w-28 text-xs" aria-label="Role"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="customer">customer</SelectItem>
        <SelectItem value="staff">staff</SelectItem>
        <SelectItem value="admin">admin</SelectItem>
      </SelectContent>
    </Select>
  )
}
