"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Loader2, Trash2, ShieldCheck, BadgeCheck } from "lucide-react"
import { toast } from "sonner"
import { apiFetch, ApiError } from "@/lib/client-api"
import { normalizeBody, BODY_REF, type RawBodyDims } from "@/lib/fit/scoring"

interface Props {
  exists: boolean
  initialPreferredFit: "slim" | "true-to-size" | "relaxed"
  initialUnit: "cm" | "in"
  updatedAt: string | null
  consentAt: string | null
}

type DimKey = keyof RawBodyDims
const DIMS: { key: DimKey; label: string; hint: string }[] = [
  { key: "chest", label: "Chest", hint: "Around the fullest part" },
  { key: "waist", label: "Waist", hint: "At the natural waistline" },
  { key: "hip", label: "Hip", hint: "Around the fullest part" },
  { key: "inseam", label: "Inseam", hint: "Crotch to ankle bone" },
  { key: "shoulder", label: "Shoulder", hint: "Seam to seam across the back" },
  { key: "height", label: "Height", hint: "Barefoot" },
]

const CM_PLACEHOLDER: Record<DimKey, string> = { chest: "96", waist: "80", hip: "100", inseam: "81", shoulder: "45", height: "178" }

export function FitPassportManager({ exists, initialPreferredFit, initialUnit, updatedAt, consentAt }: Props) {
  const router = useRouter()
  const [unit, setUnit] = useState<"cm" | "in">(initialUnit)
  const [preferredFit, setPreferredFit] = useState(initialPreferredFit)
  const [values, setValues] = useState<Record<DimKey, string>>({ chest: "", waist: "", hip: "", inseam: "", shoulder: "", height: "" })
  const [consent, setConsent] = useState(false)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const toCm = (n: number) => (unit === "in" ? n * 2.54 : n)

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    const raw = {} as RawBodyDims
    for (const { key } of DIMS) {
      const n = Number(values[key])
      if (!Number.isFinite(n) || n <= 0) {
        toast.error(`Enter a valid ${key} measurement`)
        return
      }
      raw[key] = toCm(n)
    }
    if (!consent) {
      toast.error("Explicit consent is required to store your Fit Passport")
      return
    }
    const fitVector = normalizeBody(raw)
    setSaving(true)
    try {
      await apiFetch("/api/fit-profile", { method: "POST", body: { fitVector, preferredFit, unit, consent: true } })
      toast.success("Fit Passport saved", { description: "Size recommendations are now personalized." })
      router.refresh()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not save your Fit Passport")
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    setDeleting(true)
    try {
      await apiFetch("/api/fit-profile", { method: "DELETE" })
      toast.success("Fit Passport deleted", { description: "Your vector was permanently erased." })
      router.refresh()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not delete your Fit Passport")
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="mt-6 flex flex-col gap-6">
      {exists && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-primary/30 bg-primary/5 p-4">
          <div className="flex items-start gap-3">
            <BadgeCheck className="mt-0.5 size-5 text-primary" />
            <div>
              <p className="text-sm font-semibold text-foreground">Fit Passport is active</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {consentAt ? `Consent recorded ${new Date(consentAt).toLocaleDateString()}` : "Consent recorded"}
                {updatedAt ? ` · last updated ${new Date(updatedAt).toLocaleDateString()}` : ""} · preferred fit: {preferredFit}
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" className="border-destructive/40 text-destructive hover:bg-destructive/10" onClick={handleDelete} disabled={deleting}>
            {deleting ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Trash2 className="mr-2 size-4" />}
            Delete Fit Passport
          </Button>
        </div>
      )}

      <Card>
        <CardContent className="pt-6">
          <form onSubmit={handleSave}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-foreground">Measurements</h3>
              <div className="flex items-center gap-1 rounded-lg border border-border p-1 text-xs">
                {(["cm", "in"] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setUnit(u)}
                    className={`rounded-md px-3 py-1 font-medium transition-colors ${unit === u ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    {u === "cm" ? "cm" : "inches"}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {DIMS.map(({ key, label, hint }) => (
                <div key={key} className="flex flex-col gap-1.5">
                  <label htmlFor={`fit-${key}`} className="text-xs font-medium text-muted-foreground">
                    {label} <span className="font-normal">({unit})</span>
                  </label>
                  <Input
                    id={`fit-${key}`}
                    inputMode="decimal"
                    placeholder={unit === "cm" ? CM_PLACEHOLDER[key] : undefined}
                    value={values[key]}
                    min={unit === "cm" ? BODY_REF[key][0] * 0.7 : BODY_REF[key][0] * 0.7 / 2.54}
                    max={unit === "cm" ? BODY_REF[key][1] * 1.3 : BODY_REF[key][1] * 1.3 / 2.54}
                    onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
                    disabled={saving}
                    required
                  />
                  <span className="text-[10px] text-muted-foreground">{hint}</span>
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-col gap-1.5 sm:max-w-xs">
              <label htmlFor="preferred-fit" className="text-xs font-medium text-muted-foreground">Preferred fit style</label>
              <Select value={preferredFit} onValueChange={(v) => setPreferredFit((v as typeof preferredFit) ?? "true-to-size")}>
                <SelectTrigger id="preferred-fit"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="slim">Slim — close to the body</SelectItem>
                  <SelectItem value="true-to-size">True to size</SelectItem>
                  <SelectItem value="relaxed">Relaxed — a bit of ease</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <label className="mt-4 flex items-start gap-2 rounded-lg border border-border bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
              <Checkbox checked={consent} onCheckedChange={(v) => setConsent(v === true)} disabled={saving} className="mt-0.5" />
              <span>
                <span className="flex items-center gap-1.5 font-semibold text-foreground"><ShieldCheck className="size-3.5 text-primary" /> Consent to store my Fit Passport</span>
                I consent to Lakshimi Textiles storing my normalized fit vector (six 0–1 numbers), my preferred fit and this consent
                timestamp, solely to personalize size recommendations and reduce returns. Raw measurements never leave
                this device. I can delete it at any time and it will be erased immediately (GDPR Art. 7, Art. 17).
              </span>
            </label>

            <div className="mt-4">
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                {exists ? "Update Fit Passport" : "Save Fit Passport"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <p className="text-[11px] leading-relaxed text-muted-foreground">
        How it works: your six measurements are scaled against our reference population entirely in your browser, then
        discarded — we only receive the six-number vector. On product pages we compare your vector to the garment&apos;s
        measured dimensions to score every size. Estimates, not guarantees; exchanges under the Fit Guarantee are always
        available if a size misses.
      </p>
    </div>
  )
}
