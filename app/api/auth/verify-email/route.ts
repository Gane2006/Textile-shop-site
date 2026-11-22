import { NextResponse } from "next/server"
import { verifyEmailSchema } from "@/lib/validators"
import { verifyEmailToken, AuthError } from "@/lib/auth"
import { mutationGuard, clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"

export const dynamic = "force-dynamic"

export async function POST(req: Request) {
  const guard = mutationGuard(req)
  if (!guard.ok) return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  const rl = await rateLimit("auth:verify", clientIp(req), 20, 3600)
  if (!rl.allowed) return NextResponse.json({ error: { code: "rate_limited", message: "Too many attempts." } }, { status: 429 })

  const body = await req.json().catch(() => null)
  const parsed = verifyEmailSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: { code: "invalid_input", message: "Invalid token." } }, { status: 400 })

  try {
    await verifyEmailToken(parsed.data.token)
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: { code: error.code, message: error.message } }, { status: 400 })
    throw error
  }
}
