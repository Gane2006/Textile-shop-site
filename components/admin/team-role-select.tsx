"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2, ShieldOff } from "lucide-react"
import { toast } from "sonner"

import { apiFetch, ApiError } from "@/lib/client-api"
import { Button } from "@/components/ui/button"

type Role = "customer" | "staff" | "admin"

export function TeamRoleSelect({
  customerId,
  name,
  email,
  role,
  isSelf,
}: {
  customerId: string
  name: string
  email: string
  role: Role
  isSelf: boolean
}) {
  const router = useRouter()
  const [roleValue, setRoleValue] = React.useState<Role>(role)
  const [lastRole, setLastRole] = React.useState<Role>(role)
  const [confirming, setConfirming] = React.useState(false)
  const [busy, setBusy] = React.useState(false)

  // React-sanctioned render-time sync after a successful role change and refresh.
  if (lastRole !== role) {
    setLastRole(role)
    setRoleValue(role)
    setConfirming(false)
  }

  const dirty = roleValue !== role
  const isRevoke = roleValue === "customer"
  const isDemotion = (role === "admin" && roleValue !== "admin") || (role === "staff" && roleValue === "customer")

  async function commit() {
    setBusy(true)
    try {
      await apiFetch("/api/admin/team", {
        method: "PATCH",
        body: { customerId, role: roleValue },
      })
      toast.success(isRevoke ? `Access revoked for ${email}` : `${name} is now ${roleValue}`)
      setConfirming(false)
      router.refresh()
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Could not change this role")
    } finally {
      setBusy(false)
    }
  }

  if (isSelf) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-primary/15 px-2.5 py-1 text-[11px] font-medium text-primary">
          {role} · you
        </span>
        <span className="text-[11px] text-muted-foreground">Self-demotion is blocked</span>
      </div>
    )
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={roleValue}
          onChange={(event) => {
            setRoleValue(event.target.value as Role)
            setConfirming(false)
          }}
          aria-label={`Role for ${email}`}
          className="h-8 rounded-lg border border-border bg-background px-2 text-xs"
        >
          <option value="customer">customer (no access)</option>
          <option value="staff">staff</option>
          <option value="admin">admin</option>
        </select>
        {dirty && !confirming && (
          <Button size="xs" variant="outline" onClick={() => setConfirming(true)}>
            Review change
          </Button>
        )}
      </div>
      {confirming && (
        <div className="w-full rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs">
          <p className="font-medium">
            {isRevoke ? "Revoke staff access?" : "Change this role?"}
          </p>
          <p className="mt-1 text-muted-foreground">
            {email}: <span className="font-medium">{role}</span> → <span className="font-medium">{roleValue}</span>.
            {isDemotion && " All active sessions for this user will be invalidated immediately."}
          </p>
          <div className="mt-2 flex gap-2">
            <Button size="xs" variant={isRevoke ? "destructive" : "default"} onClick={commit} disabled={busy}>
              {busy && <Loader2 className="size-3 animate-spin" aria-hidden="true" />}
              {isRevoke ? <ShieldOff aria-hidden="true" /> : null}
              {isRevoke ? "Confirm revoke" : "Confirm change"}
            </Button>
            <Button size="xs" variant="ghost" onClick={() => { setConfirming(false); setRoleValue(role) }} disabled={busy}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
