"use client"

import { useCallback, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Loader2, Plus, Trash2, Star, MapPin } from "lucide-react"
import { toast } from "sonner"
import { apiFetch, ApiError } from "@/lib/client-api"

interface Address {
  id: string
  label: string
  name: string
  street: string
  city: string
  state: string
  zip: string
  country: string
  phone: string | null
  isDefault: boolean
}

const emptyForm = { label: "Home", name: "", street: "", city: "", state: "", zip: "", country: "US", phone: "", isDefault: false }

export function AddressesManager() {
  const [addresses, setAddresses] = useState<Address[]>([])
  const [loading, setLoading] = useState(true)
  const [adding, setAdding] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState(emptyForm)

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ addresses: Address[] }>("/api/account/addresses")
      setAddresses(res.addresses)
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not load addresses")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void Promise.resolve().then(load) }, [load])

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await apiFetch("/api/account/addresses", { method: "POST", body: form })
      toast.success("Address saved")
      setForm(emptyForm)
      setAdding(false)
      await load()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not save the address")
    } finally {
      setSaving(false)
    }
  }

  async function makeDefault(a: Address) {
    try {
      await apiFetch(`/api/account/addresses/${a.id}`, { method: "PATCH", body: { isDefault: true } })
      await load()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not update")
    }
  }

  async function remove(a: Address) {
    try {
      await apiFetch(`/api/account/addresses/${a.id}`, { method: "DELETE" })
      toast.success("Address removed")
      setAddresses((prev) => prev.filter((x) => x.id !== a.id))
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not remove")
    }
  }

  const field = (key: keyof typeof emptyForm, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-medium text-muted-foreground" htmlFor={`addr-${key}`}>{label}</label>
      <Input
        id={`addr-${key}`}
        value={String(form[key])}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
        disabled={saving}
        {...props}
      />
    </div>
  )

  if (loading) return <div className="mt-6 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading addresses…</div>

  return (
    <div className="mt-6 flex flex-col gap-4">
      {addresses.length === 0 && !adding && (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No addresses saved yet.</p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {addresses.map((a) => (
          <Card key={a.id} className={a.isDefault ? "border-primary/40" : undefined}>
            <CardContent className="flex h-full flex-col gap-2 pt-5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-semibold text-foreground"><MapPin className="size-4 text-muted-foreground" />{a.label}{a.isDefault && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">Default</span>}</span>
                <div className="flex items-center gap-1">
                  {!a.isDefault && (
                    <Button variant="ghost" size="icon" className="size-8" onClick={() => makeDefault(a)} aria-label="Set as default" title="Set as default">
                      <Star className="size-4" />
                    </Button>
                  )}
                  <Button variant="ghost" size="icon" className="size-8 text-muted-foreground hover:text-destructive" onClick={() => remove(a)} aria-label="Delete address" title="Delete">
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                <span className="font-medium text-foreground">{a.name}</span><br />
                {a.street}<br />{a.city}, {a.state} {a.zip}<br />{a.country}{a.phone ? <><br />{a.phone}</> : null}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {adding ? (
        <form onSubmit={handleAdd} className="rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold text-foreground">New address</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-muted-foreground" htmlFor="addr-label">Label</label>
              <Select value={form.label} onValueChange={(v) => setForm((f) => ({ ...f, label: v ?? "Home" }))}>
                <SelectTrigger id="addr-label"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["Home", "Work", "Other"].map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {field("name", "Full name", { required: true, autoComplete: "name" })}
            <div className="sm:col-span-2">{field("street", "Street", { required: true, autoComplete: "street-address" })}</div>
            {field("city", "City", { required: true })}
            {field("state", "State", { required: true })}
            {field("zip", "ZIP / postal", { required: true })}
            {field("country", "Country (2-letter)", { required: true, maxLength: 2 })}
            <div className="sm:col-span-2">{field("phone", "Phone (optional)", { type: "tel" })}</div>
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
            <Checkbox checked={form.isDefault} onCheckedChange={(v) => setForm((f) => ({ ...f, isDefault: v === true }))} />
            Set as default address
          </label>
          <div className="mt-4 flex gap-2">
            <Button type="submit" disabled={saving}>{saving ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}Save address</Button>
            <Button type="button" variant="outline" onClick={() => { setAdding(false); setForm(emptyForm) }} disabled={saving}>Cancel</Button>
          </div>
        </form>
      ) : (
        <Button variant="outline" className="self-start" onClick={() => setAdding(true)}>
          <Plus className="mr-2 size-4" /> Add address
        </Button>
      )}
    </div>
  )
}
