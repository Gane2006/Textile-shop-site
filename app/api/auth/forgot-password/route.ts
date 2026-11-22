import { NextResponse } from "next/server"
import { forgotPasswordSchema } from "@/lib/validators"
import { issueVerificationToken } from "@/lib/auth"
import { mutationGuard, clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { db } from "@/lib/db"

export const dynamic = "force-dynamic"

// Always answers the same — never reveal whether the email exists.
export async function POST(req: Request) {
  const guard = mutationGuard(req)
  if (!guard.ok) return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  const rl = await rateLimit("auth:forgot", clientIp(req), 5, 3600)
  if (!rl.allowed) return NextResponse.json({ error: { code: "rate_limited", message: "Too many attempts. Please try again later." } }, { status: 429 })

  const body = await req.json().catch(() => null)
  const parsed = forgotPasswordSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ ok: true }) // uniform response

  const email = parsed.data.email.trim().toLowerCase()
  const customer = await db.customer.findUnique({ where: { email }, select: { id: true, passwordHash: true } })
  if (customer?.passwordHash) {
    await issueVerificationToken(email, "reset-password").catch(() => undefined)
  }
  return NextResponse.json({ ok: true })
}
