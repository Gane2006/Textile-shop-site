import { NextResponse } from "next/server"
import { fitProfileSchema } from "@/lib/validators"
import { getSessionCustomer } from "@/lib/auth"
import { mutationGuard, clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { db } from "@/lib/db"
import { logger } from "@/lib/logger"

export const dynamic = "force-dynamic"

// Fit Passport: the client derives a normalized fit vector ON DEVICE (raw
// measurements never leave the browser) and stores only that vector here,
// behind explicit consent (GDPR Art. 7). Deletion is immediate and total.

export async function GET() {
  const session = await getSessionCustomer()
  if (!session) return NextResponse.json({ error: { code: "not_authenticated", message: "Please sign in." } }, { status: 401 })
  const profile = await db.fitProfile.findUnique({
    where: { customerId: session.id },
    select: { preferredFit: true, unit: true, consentAt: true, updatedAt: true },
  })
  return NextResponse.json({ exists: Boolean(profile), profile })
}

export async function POST(req: Request) {
  const guard = mutationGuard(req)
  if (!guard.ok) return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  const rl = await rateLimit("fit-profile", clientIp(req), 20, 3600)
  if (!rl.allowed) return NextResponse.json({ error: { code: "rate_limited", message: "Too many attempts." } }, { status: 429 })

  const session = await getSessionCustomer()
  if (!session) return NextResponse.json({ error: { code: "not_authenticated", message: "Please sign in." } }, { status: 401 })

  const body = await req.json().catch(() => null)
  const parsed = fitProfileSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "invalid_input", message: parsed.error.issues[0]?.message ?? "Invalid fit profile." } }, { status: 400 })
  }

  await db.fitProfile.upsert({
    where: { customerId: session.id },
    create: {
      customerId: session.id,
      fitVector: parsed.data.fitVector as unknown as object,
      preferredFit: parsed.data.preferredFit,
      unit: parsed.data.unit,
      consentAt: new Date(),
    },
    update: {
      fitVector: parsed.data.fitVector as unknown as object,
      preferredFit: parsed.data.preferredFit,
      unit: parsed.data.unit,
      consentAt: new Date(),
    },
  })
  logger.info("fit.profile_saved", { customerId: session.id })
  return NextResponse.json({ ok: true })
}

export async function DELETE(req: Request) {
  const guard = mutationGuard(req)
  if (!guard.ok) return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  const rl = await rateLimit("fit-profile", clientIp(req), 20, 3600)
  if (!rl.allowed) return NextResponse.json({ error: { code: "rate_limited", message: "Too many attempts." } }, { status: 429 })

  const session = await getSessionCustomer()
  if (!session) return NextResponse.json({ error: { code: "not_authenticated", message: "Please sign in." } }, { status: 401 })

  await db.fitProfile.deleteMany({ where: { customerId: session.id } })
  logger.info("fit.profile_deleted", { customerId: session.id })
  return NextResponse.json({ ok: true })
}
