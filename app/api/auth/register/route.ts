import { NextResponse } from "next/server"
import { registerSchema } from "@/lib/validators"
import { registerCustomer, createSession, AuthError } from "@/lib/auth"
import { mergeGuestDataOnLogin } from "@/lib/guest-merge"
import { mutationGuard, clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"

export const dynamic = "force-dynamic"

export async function POST(req: Request) {
  const guard = mutationGuard(req)
  if (!guard.ok) return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  const ip = clientIp(req)
  const rl = await rateLimit("auth:register", ip, 10, 3600)
  if (!rl.allowed) return NextResponse.json({ error: { code: "rate_limited", message: "Too many attempts. Please try again later." } }, { status: 429 })

  const body = await req.json().catch(() => null)
  const parsed = registerSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "invalid_input", message: parsed.error.issues[0]?.message ?? "Invalid input." } }, { status: 400 })
  }

  try {
    const customer = await registerCustomer(parsed.data)
    await createSession(customer.id, { ip, userAgent: req.headers.get("user-agent") ?? undefined })
    await mergeGuestDataOnLogin(customer.id).catch(() => undefined) // best-effort; never blocks signup
    return NextResponse.json({ ok: true, customer: { id: customer.id, email: customer.email, name: customer.name } }, { status: 201 })
  } catch (error) {
    if (error instanceof AuthError && error.code === "email_taken") {
      return NextResponse.json({ error: { code: "email_taken", message: error.message } }, { status: 409 })
    }
    throw error
  }
}
