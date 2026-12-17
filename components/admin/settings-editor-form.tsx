"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2, RotateCcw, Save } from "lucide-react"
import { toast } from "sonner"

import { apiFetch, ApiError } from "@/lib/client-api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export type EditableSettingsValues = {
  shopName: string
  consoleName: string
  shopTimezone: string
  supportInbox: string
  lowStockThreshold: number
  slowMovingDays: number
  telegramBotEnabled: boolean
}

const TIMEZONES = [
  "Asia/Kolkata",
  "UTC",
  "Asia/Dubai",
  "Asia/Singapore",
  "Europe/London",
  "America/New_York",
]

export function SettingsEditorForm({ initial }: { initial: EditableSettingsValues }) {
  const router = useRouter()
  const [saved, setSaved] = React.useState<EditableSettingsValues>(initial)
  const [form, setForm] = React.useState<EditableSettingsValues>(initial)
  const [saving, setSaving] = React.useState(false)

  const dirty =
    form.shopName !== saved.shopName ||
    form.consoleName !== saved.consoleName ||
    form.shopTimezone !== saved.shopTimezone ||
    form.supportInbox !== saved.supportInbox ||
    form.lowStockThreshold !== saved.lowStockThreshold ||
    form.slowMovingDays !== saved.slowMovingDays ||
    form.telegramBotEnabled !== saved.telegramBotEnabled

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const updated = await apiFetch<EditableSettingsValues>("/api/admin/settings", {
        method: "PATCH",
        body: JSON.stringify(form),
      })
      setSaved(updated)
      setForm(updated)
      toast.success("Settings saved", { description: "Admin console branding and preferences updated." })
      router.refresh()
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Could not save settings")
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="shopName">Shop / Console Name</Label>
          <Input
            id="shopName"
            value={form.shopName}
            onChange={(e) => setForm((f) => ({ ...f, shopName: e.target.value }))}
            placeholder="Sri Lakshmi Textiles"
            required
          />
          <p className="text-[11px] text-muted-foreground">Shown in the admin sidebar, topbar, and exported reports.</p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="consoleName">Console Subtitle</Label>
          <Input
            id="consoleName"
            value={form.consoleName}
            onChange={(e) => setForm((f) => ({ ...f, consoleName: e.target.value }))}
            placeholder="Operations Console"
            required
          />
          <p className="text-[11px] text-muted-foreground">Displayed under the shop name in the navigation sidebar.</p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="shopTimezone">Shop Timezone</Label>
          <select
            id="shopTimezone"
            className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
            value={form.shopTimezone}
            onChange={(e) => setForm((f) => ({ ...f, shopTimezone: e.target.value }))}
          >
            {TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
          <p className="text-[11px] text-muted-foreground">Used for daily/monthly sales report boundaries.</p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="supportInbox">Support Inbox Email</Label>
          <Input
            id="supportInbox"
            type="email"
            value={form.supportInbox}
            onChange={(e) => setForm((f) => ({ ...f, supportInbox: e.target.value }))}
            required
          />
          <p className="text-[11px] text-muted-foreground">Primary customer support contact address.</p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="lowStockThreshold">Low Stock Threshold (units)</Label>
          <Input
            id="lowStockThreshold"
            type="number"
            min={1}
            max={500}
            value={form.lowStockThreshold}
            onChange={(e) => setForm((f) => ({ ...f, lowStockThreshold: Number(e.target.value) || 10 }))}
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="slowMovingDays">Default Slow-Moving Threshold (days)</Label>
          <Input
            id="slowMovingDays"
            type="number"
            min={1}
            max={365}
            value={form.slowMovingDays}
            onChange={(e) => setForm((f) => ({ ...f, slowMovingDays: Number(e.target.value) || 30 }))}
            required
          />
        </div>
      </div>

      <div className="flex items-center justify-between rounded-lg border border-border bg-muted/20 px-3.5 py-2.5">
        <div>
          <p className="text-sm font-medium">Telegram Bot Integration</p>
          <p className="text-[11px] text-muted-foreground">
            Safely pause or resume Telegram webhook processing without deleting server secrets.
          </p>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={form.telegramBotEnabled}
            onChange={(e) => setForm((f) => ({ ...f, telegramBotEnabled: e.target.checked }))}
          />
          {form.telegramBotEnabled ? "Enabled" : "Paused"}
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!dirty || saving}
          onClick={() => setForm(saved)}
        >
          <RotateCcw className="mr-1.5 size-3.5" />
          Reset
        </Button>
        <Button type="submit" size="sm" disabled={!dirty || saving}>
          {saving ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <Save className="mr-1.5 size-3.5" />}
          Save Settings
        </Button>
      </div>
    </form>
  )
}
