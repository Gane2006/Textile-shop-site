import { NextResponse } from "next/server"
import { resetPasswordSchema } from "@/lib/validators"
import { resetPasswordWithToken, AuthError } from "@/lib/auth"
import { mutationGuard, clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"

export const dynamic = "force-dynamic"

export async function POST(req: Request) {
  const guard = mutationGuard(req)
  if (!guard.ok) return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  const rl = await rateLimit("auth:reset", clientIp(req), 10, 3600)
  if (!rl.allowed) return NextResponse.json({ error: { code: "rate_limited", message: "Too many attempts." } }, { status: 429 })

  const body = await req.json().catch(() => null)
  const parsed = resetPasswordSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "invalid_input", message: parsed.error.issues[0]?.message ?? "Invalid input." } }, { status: 400 })
  }

  try {
    await resetPasswordWithToken(parsed.data.token, parsed.data.password)
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: { code: error.code, message: error.message } }, { status: 400 })
    throw error
  }
}
