import { NextResponse } from "next/server"
import { z } from "zod"
import { getSessionCustomer, AuthError } from "@/lib/auth"
import { mutationGuard, clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { db } from "@/lib/db"
import { verifyPassword, hashPassword } from "@/lib/password"
import { getAuthToken, sha256 } from "@/lib/session"

export const dynamic = "force-dynamic"

const bodySchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(8).max(200).regex(/[a-zA-Z]/, "Letter required").regex(/[0-9]/, "Number required"),
})

export async function POST(req: Request) {
  const guard = mutationGuard(req)
  if (!guard.ok) return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  const rl = await rateLimit("password", clientIp(req), 10, 3600)
  if (!rl.allowed) return NextResponse.json({ error: { code: "rate_limited", message: "Too many attempts." } }, { status: 429 })
  const session = await getSessionCustomer()
  if (!session) return NextResponse.json({ error: { code: "not_authenticated", message: "Please sign in." } }, { status: 401 })

  const body = await req.json().catch(() => null)
  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "invalid_input", message: parsed.error.issues[0]?.message ?? "Invalid input." } }, { status: 400 })
  }

  const customer = await db.customer.findUnique({ where: { id: session.id }, select: { passwordHash: true } })
  if (!customer?.passwordHash || !verifyPassword(parsed.data.currentPassword, customer.passwordHash)) {
    return NextResponse.json({ error: { code: "invalid_credentials", message: "Your current password is incorrect." } }, { status: 400 })
  }

  const currentToken = await getAuthToken()
  const currentHash = currentToken ? sha256(currentToken) : null
  await db.$transaction([
    db.customer.update({ where: { id: session.id }, data: { passwordHash: hashPassword(parsed.data.newPassword) } }),
    // Sign out all devices except this one.
    db.session.deleteMany({ where: { customerId: session.id, ...(currentHash ? { tokenHash: { not: currentHash } } : {}) } }),
  ])
  return NextResponse.json({ ok: true })
}
