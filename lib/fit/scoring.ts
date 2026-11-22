// ─────────────────────────────────────────────────────────────
// FIT PASSPORT — explainable fit scoring.
// Pure functions, no I/O: runs identically on the server (order
// risk, admin analytics) and in the browser (guest Fit Score).
//
// Privacy model: raw body measurements never leave the device.
// The browser derives a normalized 6-number vector; only the vector
// is persisted (anonymously keyed, explicit consent, deletable).
// ─────────────────────────────────────────────────────────────

export const BODY_REF = {
  chest: [70, 140],
  waist: [55, 130],
  hip: [70, 140],
  inseam: [60, 95],
  shoulder: [34, 56],
  height: [145, 205],
} as const

export type FitIntent = "slim" | "true-to-size" | "relaxed" | "oversized"
export type PreferredFit = "slim" | "true-to-size" | "relaxed"

/** [chest, waist, hip, inseam, shoulder, height] normalized to 0..1 */
export type FitVector = [number, number, number, number, number, number]

export interface RawBodyDims {
  chest: number
  waist: number
  hip: number
  inseam: number
  shoulder: number
  height: number
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n))
const norm = (v: number, [min, max]: readonly [number, number]) => clamp01((v - min) / (max - min))
const denorm = (n: number, [min, max]: readonly [number, number]) => min + clamp01(n) * (max - min)

export function normalizeBody(raw: RawBodyDims): FitVector {
  return [
    norm(raw.chest, BODY_REF.chest),
    norm(raw.waist, BODY_REF.waist),
    norm(raw.hip, BODY_REF.hip),
    norm(raw.inseam, BODY_REF.inseam),
    norm(raw.shoulder, BODY_REF.shoulder),
    norm(raw.height, BODY_REF.height),
  ]
}

export function denormalizeVector(v: FitVector | number[]): RawBodyDims {
  const [chest, waist, hip, inseam, shoulder, height] = v
  return {
    chest: denorm(chest ?? 0.5, BODY_REF.chest),
    waist: denorm(waist ?? 0.5, BODY_REF.waist),
    hip: denorm(hip ?? 0.5, BODY_REF.hip),
    inseam: denorm(inseam ?? 0.5, BODY_REF.inseam),
    shoulder: denorm(shoulder ?? 0.5, BODY_REF.shoulder),
    height: denorm(height ?? 0.5, BODY_REF.height),
  }
}

export interface GarmentMeasurements {
  size: string
  chest?: number | null
  length?: number | null
  sleeve?: number | null
  inseam?: number | null
  rise?: number | null
  waist?: number | null
  hip?: number | null
  shoulder?: number | null
  stretchPct: number // 0–30
  fitIntent: FitIntent
}

export interface FitLineNote {
  part: "chest" | "shoulder" | "sleeve" | "length" | "waist" | "hip" | "inseam" | "rise"
  deltaCm: number
  direction: "short" | "long" | "tight" | "roomy" | "true"
  text: string
}

export interface SizeFitScore {
  size: string
  score: number // 0–100
  label: "Excellent" | "Good" | "Fair" | "Poor"
  notes: FitLineNote[]
  warnings: string[]
}

export interface FitAssessment {
  recommendedSize: string | null
  confidence: "low" | "medium" | "high"
  results: SizeFitScore[]
  summary: string
}

const IDEAL_CHEST_EASE: Record<FitIntent, number> = { slim: 9, "true-to-size": 13, relaxed: 19, oversized: 25 }
const IDEAL_SHOULDER_EASE: Record<FitIntent, number> = { slim: 0.5, "true-to-size": 2, relaxed: 4, oversized: 6 }
const IDEAL_WAIST_EASE: Record<FitIntent, number> = { slim: 2, "true-to-size": 4, relaxed: 7, oversized: 10 }
const IDEAL_HIP_EASE: Record<FitIntent, number> = { slim: 4, "true-to-size": 8, relaxed: 12, oversized: 16 }

const prefOffset = (pref: PreferredFit) => (pref === "slim" ? -4 : pref === "relaxed" ? 4 : 0)

const noteText = (part: FitLineNote["part"], delta: number, direction: FitLineNote["direction"]): string => {
  const abs = Math.abs(delta).toFixed(abs1(delta) ? 1 : 0)
  switch (part) {
    case "chest": return direction === "tight" ? `chest ${abs} cm snug` : direction === "roomy" ? `chest ${abs} cm of ease` : "chest true"
    case "shoulder": return direction === "true" ? "shoulders true" : direction === "tight" ? `shoulders ${abs} cm narrow` : `shoulders ${abs} cm extended`
    case "sleeve": return direction === "true" ? "sleeve true" : direction === "short" ? `sleeve ${abs} cm short` : `sleeve ${abs} cm long`
    case "length": return direction === "true" ? "length true" : direction === "short" ? `body ${abs} cm short` : `body ${abs} cm long`
    case "waist": return direction === "tight" ? `waist ${abs} cm snug` : direction === "true" ? "waist true" : `waist ${abs} cm of ease`
    case "hip": return direction === "tight" ? `hips ${abs} cm snug` : direction === "true" ? "hips true" : `hips ${abs} cm of ease`
    case "inseam": return direction === "true" ? "inseam true" : direction === "short" ? `inseam ${abs} cm short` : `inseam ${abs} cm long`
    case "rise": return direction === "true" ? "rise true" : direction === "short" ? `rise ${abs} cm low` : `rise ${abs} cm high`
  }
}
const abs1 = (n: number) => Math.abs(n) < 10 && !Number.isInteger(n)

function scoreTop(body: RawBodyDims, g: GarmentMeasurements, pref: PreferredFit): SizeFitScore {
  const notes: FitLineNote[] = []
  const warnings: string[] = []
  const stretch = clamp01(g.stretchPct / 100)
  const idealChest = IDEAL_CHEST_EASE[g.fitIntent] + prefOffset(pref)

  // Chest (fabric stretch recovered at 50% utilization)
  const chestEff = (g.chest ?? 0) + stretch * 0.5 * (g.chest ?? 0)
  const chestDelta = chestEff - body.chest - idealChest
  const chestScore = Math.max(0, 100 - Math.max(0, Math.abs(chestDelta) - 3) * 12)
  if (chestDelta < -3) warnings.push("Will feel snug across the chest")
  notes.push({ part: "chest", deltaCm: chestDelta + idealChest, direction: chestDelta < -3 ? "tight" : chestDelta > 6 ? "roomy" : "true", text: noteText("chest", Math.abs(chestDelta), chestDelta < -3 ? "tight" : chestDelta > 6 ? "roomy" : "true") })

  // Shoulder (stretch helps less)
  const idealShoulder = IDEAL_SHOULDER_EASE[g.fitIntent] + (pref === "slim" ? -0.5 : pref === "relaxed" ? 0.5 : 0)
  const shoulderEff = (g.shoulder ?? body.shoulder + idealShoulder) + stretch * 0.3 * (g.shoulder ?? body.shoulder)
  const shoulderDelta = shoulderEff - body.shoulder - idealShoulder
  const shoulderScore = Math.max(0, 100 - Math.max(0, Math.abs(shoulderDelta) - 1) * 18)
  if (shoulderDelta < -1) warnings.push("Shoulder seams will pull")
  notes.push({ part: "shoulder", deltaCm: shoulderDelta, direction: Math.abs(shoulderDelta) <= 1 ? "true" : shoulderDelta < 0 ? "tight" : "roomy", text: noteText("shoulder", shoulderDelta, Math.abs(shoulderDelta) <= 1 ? "true" : shoulderDelta < 0 ? "tight" : "roomy") })

  // Sleeve — expected from height (explainable heuristic: sleeve ≈ 0.375 × height)
  let sleeveScore = 100
  if (g.sleeve != null) {
    const expected = body.height * 0.375
    const sleeveDelta = g.sleeve - expected
    sleeveScore = Math.max(0, 100 - Math.max(0, Math.abs(sleeveDelta) - 2.5) * 11)
    if (Math.abs(sleeveDelta) > 2.5) notes.push({ part: "sleeve", deltaCm: sleeveDelta, direction: sleeveDelta < 0 ? "short" : "long", text: noteText("sleeve", sleeveDelta, sleeveDelta < 0 ? "short" : "long") })
    else notes.push({ part: "sleeve", deltaCm: sleeveDelta, direction: "true", text: "sleeve true" })
  }

  // Body length — only penalise genuinely short bodies; extra length is stylistic
  let lengthScore = 100
  if (g.length != null) {
    const expected = body.height * 0.415
    const lengthDelta = g.length - expected
    if (lengthDelta < -4) {
      lengthScore = Math.max(0, 100 - (-lengthDelta - 4) * 9)
      notes.push({ part: "length", deltaCm: lengthDelta, direction: "short", text: noteText("length", lengthDelta, "short") })
    } else {
      notes.push({ part: "length", deltaCm: lengthDelta, direction: lengthDelta > 6 ? "long" : "true", text: noteText("length", lengthDelta, lengthDelta > 6 ? "long" : "true") })
    }
  }

  const score = chestScore * 0.5 + shoulderScore * 0.25 + sleeveScore * 0.15 + lengthScore * 0.1
  return finalize(g.size, score, notes, warnings)
}

function scoreBottom(body: RawBodyDims, g: GarmentMeasurements, pref: PreferredFit): SizeFitScore {
  const notes: FitLineNote[] = []
  const warnings: string[] = []
  const stretch = clamp01(g.stretchPct / 100)

  // Waistband (fabric stretch recovered at 50% utilization)
  const idealWaist = IDEAL_WAIST_EASE[g.fitIntent] + (pref === "slim" ? -1 : pref === "relaxed" ? 2 : 0)
  let waistScore = 80 // neutral when garment waist is not measured
  if (g.waist != null) {
    const waistEff = g.waist + stretch * 0.5 * g.waist
    const waistDelta = waistEff - body.waist - idealWaist
    waistScore = Math.max(0, 100 - Math.max(0, Math.abs(waistDelta) - 2.5) * 13)
    if (waistDelta < -2.5) warnings.push("Waistband will feel snug")
    notes.push({ part: "waist", deltaCm: waistDelta, direction: Math.abs(waistDelta) <= 2.5 ? "true" : waistDelta < 0 ? "tight" : "roomy", text: noteText("waist", waistDelta, Math.abs(waistDelta) <= 2.5 ? "true" : waistDelta < 0 ? "tight" : "roomy") })
  }

  // Hip
  const idealHip = IDEAL_HIP_EASE[g.fitIntent]
  let hipScore = 80
  if (g.hip != null) {
    const hipEff = g.hip + stretch * 0.4 * g.hip
    const hipDelta = hipEff - body.hip - idealHip
    hipScore = Math.max(0, 100 - Math.max(0, Math.abs(hipDelta) - 3) * 11)
    if (hipDelta < -3) warnings.push("Will pull across the hips")
    notes.push({ part: "hip", deltaCm: hipDelta, direction: Math.abs(hipDelta) <= 3 ? "true" : hipDelta < 0 ? "tight" : "roomy", text: noteText("hip", hipDelta, Math.abs(hipDelta) <= 3 ? "true" : hipDelta < 0 ? "tight" : "roomy") })
  }

  // Inseam — the most objective bottom measurement
  let inseamScore = 100
  if (g.inseam != null) {
    const inseamDelta = g.inseam - body.inseam
    inseamScore = Math.max(0, 100 - Math.max(0, Math.abs(inseamDelta) - 2) * 14)
    if (Math.abs(inseamDelta) <= 2) notes.push({ part: "inseam", deltaCm: inseamDelta, direction: "true", text: "inseam true" })
    else notes.push({ part: "inseam", deltaCm: inseamDelta, direction: inseamDelta < 0 ? "short" : "long", text: noteText("inseam", inseamDelta, inseamDelta < 0 ? "short" : "long") })
    if (inseamDelta < -3) warnings.push("Will crop above the ankle")
  }

  // Rise — expected crotch depth ≈ 0.21 × height
  let riseScore = 100
  if (g.rise != null) {
    const expected = body.height * 0.21
    const riseDelta = g.rise - expected
    riseScore = Math.max(0, 100 - Math.max(0, Math.abs(riseDelta) - 2.5) * 10)
    notes.push({ part: "rise", deltaCm: riseDelta, direction: Math.abs(riseDelta) <= 2.5 ? "true" : riseDelta < 0 ? "short" : "long", text: noteText("rise", riseDelta, Math.abs(riseDelta) <= 2.5 ? "true" : riseDelta < 0 ? "short" : "long") })
  }

  const score = waistScore * 0.3 + hipScore * 0.2 + inseamScore * 0.35 + riseScore * 0.15
  return finalize(g.size, score, notes, warnings)
}

function finalize(size: string, rawScore: number, notes: FitLineNote[], warnings: string[]): SizeFitScore {
  const score = Math.round(Math.min(100, Math.max(0, rawScore)))
  const label: SizeFitScore["label"] = score >= 85 ? "Excellent" : score >= 70 ? "Good" : score >= 55 ? "Fair" : "Poor"
  return { size, score, label, notes, warnings }
}

/**
 * Score one garment size against a body profile.
 * Handles tops (chest/shoulder/sleeve), bottoms (waist/hip/inseam/rise)
 * and dresses (both paths averaged).
 */
export function scoreSize(body: RawBodyDims, garment: GarmentMeasurements, preferredFit: PreferredFit = "true-to-size"): SizeFitScore {
  const hasTop = garment.chest != null
  const hasBottom = garment.inseam != null && garment.chest == null

  if (hasTop && garment.inseam != null) {
    // Dress / jumpsuit — average the two paths
    const top = scoreTop(body, garment, preferredFit)
    const bottom = scoreBottom(body, garment, preferredFit)
    const score = (top.score + bottom.score) / 2
    return finalize(garment.size, score, [...top.notes, ...bottom.notes], [...top.warnings, ...bottom.warnings])
  }
  if (hasTop) return scoreTop(body, garment, preferredFit)
  return scoreBottom(body, garment, preferredFit)
}

/** Score every available size and pick a recommendation with a confidence band. */
export function assessFit(
  vector: FitVector | number[],
  garments: GarmentMeasurements[],
  preferredFit: PreferredFit = "true-to-size",
): FitAssessment {
  if (garments.length === 0) {
    return { recommendedSize: null, confidence: "low", results: [], summary: "Fit data unavailable for this product." }
  }
  const body = denormalizeVector(vector)
  const results = garments.map((g) => scoreSize(body, g, preferredFit)).sort((a, b) => sizeRank(a.size) - sizeRank(b.size))
  const byScore = [...results].sort((a, b) => b.score - a.score)
  const best = byScore[0]
  const second = byScore[1]

  let confidence: FitAssessment["confidence"] = "low"
  if (second) {
    const gap = best.score - second.score
    if (gap >= 15) confidence = "high"
    else if (gap >= 7) confidence = "medium"
  } else if (best.score >= 70) {
    confidence = "medium"
  }

  const topNotes = best.notes.filter((n) => n.direction !== "true" && n.direction !== "roomy").slice(0, 3).map((n) => n.text)
  const trueNotes = best.notes.filter((n) => n.direction === "true").slice(0, 2).map((n) => n.text)
  const guidance = [...trueNotes, ...topNotes].slice(0, 3).join("; ")
  const summary = best.score >= 55
    ? `Size ${best.size} — ${best.score}% fit confidence for your profile${guidance ? `; ${guidance}` : ""}.`
    : `No size scores above 55% for your profile in this garment. Consider the ${best.size} with a ${preferredFit === "relaxed" ? "roomier" : "true-to-size"} alternative fit.`

  return { recommendedSize: best.score >= 55 ? best.size : null, confidence, results, summary }
}

const SIZE_ORDER = ["XXS", "XS", "S", "M", "L", "XL", "2XL", "3XL"]
export function sizeRank(size: string): number {
  const upper = size.toUpperCase().trim()
  const i = SIZE_ORDER.indexOf(upper)
  if (i >= 0) return i
  // Composite labels like "Size S · Floral" still carry a size token.
  const match = upper.match(/\b(2XL|3XL|XXS|XS|XL|S|M|L)\b/)
  if (match) {
    const j = SIZE_ORDER.indexOf(match[1])
    if (j >= 0) return j
  }
  const n = Number(upper)
  return Number.isFinite(n) ? 100 + n : 200 + upper.localeCompare("a")
}

/** Merchant-side return-risk band for a line, given its fit score. */
export function fitRiskLevel(score: number | null): "low" | "medium" | "high" {
  if (score == null) return "low" // no fit data → no signal
  if (score >= 75) return "low"
  if (score >= 55) return "medium"
  return "high"
}
