"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Loader2, Download, Trash2, ShieldAlert } from "lucide-react"
import { toast } from "sonner"
import { apiFetch, ApiError } from "@/lib/client-api"

export function ProfileManager({
  initialName,
  initialPhone,
  initialMarketingOptIn,
}: {
  initialName: string
  initialPhone: string
  initialMarketingOptIn: boolean
}) {
  const router = useRouter()
  const [name, setName] = useState(initialName)
  const [phone, setPhone] = useState(initialPhone)
  const [marketingOptIn, setMarketingOptIn] = useState(initialMarketingOptIn)
  const [savingProfile, setSavingProfile] = useState(false)

  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [savingPassword, setSavingPassword] = useState(false)

  const [exporting, setExporting] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deletePassword, setDeletePassword] = useState("")
  const [deleteConfirm, setDeleteConfirm] = useState("")
  const [deleting, setDeleting] = useState(false)

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault()
    setSavingProfile(true)
    try {
      await apiFetch("/api/account/profile", { method: "PATCH", body: { name, phone: phone || null, marketingOptIn } })
      toast.success("Profile saved")
      router.refresh()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not save")
    } finally {
      setSavingProfile(false)
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault()
    setSavingPassword(true)
    try {
      await apiFetch("/api/account/password", { method: "POST", body: { currentPassword, newPassword } })
      toast.success("Password updated", { description: "Other devices were signed out." })
      setCurrentPassword("")
      setNewPassword("")
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not change password")
    } finally {
      setSavingPassword(false)
    }
  }

  async function exportData() {
    setExporting(true)
    try {
      const res = await fetch("/api/account/export")
      if (!res.ok) throw new Error()
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = "lakshimi-textiles-export.json"
      a.click()
      URL.revokeObjectURL(url)
      toast.success("Export downloaded")
    } catch {
      toast.error("Export failed — please try again")
    } finally {
      setExporting(false)
    }
  }

  async function deleteAccount(e: React.FormEvent) {
    e.preventDefault()
    setDeleting(true)
    try {
      await apiFetch("/api/account/delete", { method: "POST", body: { password: deletePassword, confirm: deleteConfirm } })
      toast.success("Account deleted", { description: "Your data has been erased or tombstoned." })
      router.push("/")
      router.refresh()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not delete the account")
      setDeleting(false)
    }
  }

  return (
    <div className="mt-6 flex flex-col gap-6">
      {/* Profile */}
      <Card>
        <CardContent className="pt-6">
          <h3 className="text-sm font-semibold text-foreground">Your details</h3>
          <form onSubmit={saveProfile} className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="profile-name" className="text-xs font-medium text-muted-foreground">Full name</label>
              <Input id="profile-name" required value={name} onChange={(e) => setName(e.target.value)} disabled={savingProfile} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="profile-phone" className="text-xs font-medium text-muted-foreground">Phone</label>
              <Input id="profile-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} disabled={savingProfile} autoComplete="tel" />
            </div>
            <label className="flex items-center gap-2 text-sm text-muted-foreground sm:col-span-2">
              <Checkbox checked={marketingOptIn} onCheckedChange={(v) => setMarketingOptIn(v === true)} disabled={savingProfile} />
              Send me new arrivals and restock emails (unsubscribe any time)
            </label>
            <div className="sm:col-span-2">
              <Button type="submit" disabled={savingProfile}>{savingProfile ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}Save changes</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Password */}
      <Card>
        <CardContent className="pt-6">
          <h3 className="text-sm font-semibold text-foreground">Change password</h3>
          <form onSubmit={changePassword} className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="current-password" className="text-xs font-medium text-muted-foreground">Current password</label>
              <Input id="current-password" type="password" required autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} disabled={savingPassword} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="new-password" className="text-xs font-medium text-muted-foreground">New password</label>
              <Input id="new-password" type="password" required minLength={8} autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} disabled={savingPassword} />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" variant="outline" disabled={savingPassword}>{savingPassword ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}Update password</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* GDPR export */}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 pt-6">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Export your data</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">A machine-readable JSON of your profile, addresses, orders, wishlist, Fit Passport and reviews (GDPR Art. 15/20).</p>
          </div>
          <Button variant="outline" onClick={exportData} disabled={exporting}>
            {exporting ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Download className="mr-2 size-4" />}
            Download export
          </Button>
        </CardContent>
      </Card>

      {/* Delete account */}
      <Card className="border-destructive/30">
        <CardContent className="pt-6">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-destructive"><ShieldAlert className="size-4" /> Delete account</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Erases your profile, addresses, wishlist, saved items and Fit Passport immediately. Orders are kept for accounting but fully de-identified. This cannot be undone.
          </p>
          {!deleteOpen ? (
            <Button variant="outline" className="mt-3 border-destructive/40 text-destructive hover:bg-destructive/10" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="mr-2 size-4" /> Delete my account
            </Button>
          ) : (
            <form onSubmit={deleteAccount} className="mt-3 flex flex-col gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="delete-password" className="text-xs font-medium text-muted-foreground">Your password</label>
                <Input id="delete-password" type="password" required autoComplete="current-password" value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} disabled={deleting} />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="delete-confirm" className="text-xs font-medium text-muted-foreground">Type <code className="rounded bg-muted px-1">DELETE</code> to confirm</label>
                <Input id="delete-confirm" required value={deleteConfirm} onChange={(e) => setDeleteConfirm(e.target.value)} disabled={deleting} autoComplete="off" />
              </div>
              <div className="flex gap-2">
                <Button type="submit" variant="destructive" disabled={deleting || deleteConfirm !== "DELETE"}>
                  {deleting ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                  Permanently delete
                </Button>
                <Button type="button" variant="ghost" onClick={() => setDeleteOpen(false)} disabled={deleting}>Cancel</Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
