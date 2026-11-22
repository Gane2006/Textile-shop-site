import { NextResponse } from "next/server"
import { loginSchema } from "@/lib/validators"
import { signIn, AuthError } from "@/lib/auth"
import { mergeGuestDataOnLogin } from "@/lib/guest-merge"
import { mutationGuard, clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"

export const dynamic = "force-dynamic"

export async function POST(req: Request) {
  const guard = mutationGuard(req)
  if (!guard.ok) return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  const ip = clientIp(req)
  const rl = await rateLimit("auth:login", ip, 10, 300)
  if (!rl.allowed) return NextResponse.json({ error: { code: "rate_limited", message: "Too many attempts. Please try again in a few minutes." } }, { status: 429 })

  const body = await req.json().catch(() => null)
  const parsed = loginSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "invalid_input", message: "Enter a valid email and password." } }, { status: 400 })
  }

  try {
    const customer = await signIn(parsed.data, { ip, userAgent: req.headers.get("user-agent") ?? undefined })
    await mergeGuestDataOnLogin(customer.id).catch(() => undefined) // best-effort; never blocks sign-in
    return NextResponse.json({ ok: true, customer: { id: customer.id, email: customer.email, name: customer.name, role: customer.role } })
  } catch (error) {
    if (error instanceof AuthError && error.code === "invalid_credentials") {
      return NextResponse.json({ error: { code: "invalid_credentials", message: error.message } }, { status: 401 })
    }
    throw error
  }
}
