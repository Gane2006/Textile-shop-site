import { NextResponse, type NextRequest } from "next/server"
import { getSessionCustomer } from "@/lib/auth"
import { db } from "@/lib/db"
import { rateLimit } from "@/lib/rate-limit"
import { assessFit, type FitVector, type GarmentMeasurements, type PreferredFit } from "@/lib/fit/scoring"

export const dynamic = "force-dynamic"

// Computes a fit assessment for the signed-in shopper and a product's garment
// measurements. Runs on the server (vector never leaves the session); the ISR'd
// PDP calls it client-side after mount.

export async function GET(req: NextRequest) {
  const productId = req.nextUrl.searchParams.get("productId") ?? ""
  if (!/^[\w-]{1,64}$/.test(productId)) return NextResponse.json({ error: { code: "invalid_input", message: "Invalid product." } }, { status: 400 })

  const rl = await rateLimit("fit-score", productId.slice(0, 40), 120, 60)
  if (!rl.allowed) return NextResponse.json({ error: { code: "rate_limited", message: "Too many requests." } }, { status: 429 })

  const session = await getSessionCustomer()
  if (!session) return NextResponse.json({ hasProfile: false, reason: "not_authenticated" })

  const profile = await db.fitProfile.findUnique({ where: { customerId: session.id } })
  if (!profile) return NextResponse.json({ hasProfile: false })

  const garments = await db.garmentFitProfile.findMany({
    where: { productId },
    orderBy: { size: "asc" },
  })
  if (garments.length === 0) {
    return NextResponse.json({ hasProfile: true, available: false })
  }

  const measurements: GarmentMeasurements[] = garments.map((g) => ({
    size: g.size,
    chest: g.garmentChest ?? null,
    shoulder: g.garmentShoulder ?? null,
    sleeve: g.garmentSleeve ?? null,
    length: g.garmentLength ?? null,
    waist: g.garmentWaist ?? null,
    hip: g.garmentHip ?? null,
    inseam: g.garmentInseam ?? null,
    rise: g.garmentRise ?? null,
    stretchPct: g.stretchPct,
    fitIntent: g.fitIntent as GarmentMeasurements["fitIntent"],
  }))

  const vector = profile.fitVector as unknown as FitVector
  const assessment = assessFit(vector, measurements, profile.preferredFit as PreferredFit)

  return NextResponse.json({
    hasProfile: true,
    available: true,
    recommendedSize: assessment.recommendedSize,
    confidence: assessment.confidence,
    summary: assessment.summary,
    results: assessment.results.map((r) => ({
      size: r.size,
      score: r.score,
      label: r.label,
      notes: r.notes.map((n) => n.text),
      warnings: r.warnings,
    })),
  })
}
