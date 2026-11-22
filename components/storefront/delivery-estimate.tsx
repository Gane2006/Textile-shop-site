"use client"

import { useState } from "react"
import { MapPin, Truck, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

interface EstimateResponse {
  from: string
  to: string
  zoneLabel: string
  minDays: number
  maxDays: number
}

const COUNTRIES: Array<{ code: string; label: string }> = [
  { code: "US", label: "United States" },
  { code: "IN", label: "India" },
  { code: "GB", label: "United Kingdom" },
]

// Zone-based estimate from our fulfilment centre. Clearly an estimate — the
// carrier ETA is confirmed at checkout.
export function DeliveryEstimate() {
  const [zip, setZip] = useState("")
  const [country, setCountry] = useState("US")
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle")
  const [result, setResult] = useState<EstimateResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function check() {
    if (!zip.trim()) return
    setStatus("loading")
    setError(null)
    try {
      const res = await fetch(`/api/delivery-estimate?zip=${encodeURIComponent(zip.trim())}&country=${country}`)
      const json = await res.json()
      if (!res.ok) {
        setStatus("error")
        setError(json?.error?.message ?? "Could not check that postal code.")
        return
      }
      setResult(json as EstimateResponse)
      setStatus("ready")
    } catch {
      setStatus("error")
      setError("Could not check right now. Please try again.")
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-sm font-medium text-foreground">
        <MapPin className="size-4 text-muted-foreground" />
        Delivery estimate
      </div>
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          check()
        }}
      >
        <Select value={country} onValueChange={(v) => { setCountry(v ?? "US"); setResult(null); setStatus("idle") }}>
          <SelectTrigger className="h-9 w-[132px] shrink-0" aria-label="Country">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {COUNTRIES.map((c) => (
              <SelectItem key={c.code} value={c.code}>{c.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          placeholder={country === "IN" ? "PIN code" : country === "US" ? "ZIP code" : "Postal code"}
          className="h-9 max-w-36"
          value={zip}
          onChange={(e) => setZip(e.target.value)}
          aria-label="Postal code for delivery estimate"
          inputMode="text"
        />
        <Button type="submit" variant="outline" size="sm" disabled={status === "loading"}>
          {status === "loading" ? <Loader2 className="size-4 animate-spin" /> : "Check"}
        </Button>
      </form>
      {status === "ready" && result && (
        <p className="flex items-start gap-2 text-sm text-muted-foreground" role="status">
          <Truck className="mt-0.5 size-4 shrink-0 text-primary" />
          <span>
            Estimated delivery <strong className="text-foreground">{result.from} – {result.to}</strong>
            <span className="block text-xs">{result.zoneLabel} · estimate only, carrier ETA confirmed at checkout</span>
          </span>
        </p>
      )}
      {status === "error" && error && (
        <p className="text-sm text-destructive" role="alert">{error}</p>
      )}
    </div>
  )
}
