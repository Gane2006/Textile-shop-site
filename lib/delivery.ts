// Delivery estimates — deterministic zone logic, clearly labeled as estimates.
// Zones are measured from our NJ fulfilment centre (US) / Bengaluru DC (IN).

export interface DeliveryEstimate {
  minDays: number
  maxDays: number
  zoneLabel: string
}

export function zoneForZip(country: string, zip: string): DeliveryEstimate | null {
  const cc = country.trim().toUpperCase()
  const z = zip.trim()
  if (cc === "US") {
    if (!/^\d{5}(-\d{4})?$/.test(z)) return null
    const d = Number(z[0])
    if (d <= 2) return { minDays: 2, maxDays: 3, zoneLabel: "Zone 1 — East Coast" }
    if (d <= 5) return { minDays: 3, maxDays: 4, zoneLabel: "Zone 2 — Central" }
    if (d <= 7) return { minDays: 4, maxDays: 5, zoneLabel: "Zone 3 — South & Plains" }
    return { minDays: 5, maxDays: 7, zoneLabel: "Zone 4 — West Coast & Mountain" }
  }
  if (cc === "IN") {
    if (!/^\d{6}$/.test(z)) return null
    const d = Number(z[0])
    if (d === 5 || d === 6) return { minDays: 2, maxDays: 4, zoneLabel: "Metro DC — South" }
    if (d <= 4) return { minDays: 4, maxDays: 6, zoneLabel: "North & West India" }
    return { minDays: 3, maxDays: 5, zoneLabel: "Rest of India" }
  }
  if (cc === "GB") {
    if (!/^[A-Za-z]{1,2}\d[A-Za-z\d]?\s*\d[A-Za-z]{2}$/.test(z)) return null
    return { minDays: 2, maxDays: 4, zoneLabel: "UK" }
  }
  // Generic international sanity check — alphanumeric up to 12 chars
  if (!/^[A-Za-z0-9][A-Za-z0-9\- ]{2,11}$/.test(z)) return null
  return { minDays: 5, maxDays: 9, zoneLabel: "International" }
}

const fmt = (d: Date) => d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })

export function estimateDeliveryRange(now: Date, minDays: number, maxDays: number): { from: string; to: string; fromISO: string; toISO: string } {
  const from = new Date(now.getTime() + minDays * 86_400_000)
  const to = new Date(now.getTime() + maxDays * 86_400_000)
  return { from: fmt(from), to: fmt(to), fromISO: from.toISOString(), toISO: to.toISOString() }
}
