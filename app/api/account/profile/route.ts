import { NextResponse } from "next/server"
import { profileUpdateSchema } from "@/lib/validators"
import { getSessionCustomer } from "@/lib/auth"
import { mutationGuard, clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { db } from "@/lib/db"

export const dynamic = "force-dynamic"

export async function PATCH(req: Request) {
  const guard = mutationGuard(req)
  if (!guard.ok) return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  const rl = await rateLimit("profile", clientIp(req), 30, 3600)
  if (!rl.allowed) return NextResponse.json({ error: { code: "rate_limited", message: "Too many attempts." } }, { status: 429 })
  const session = await getSessionCustomer()
  if (!session) return NextResponse.json({ error: { code: "not_authenticated", message: "Please sign in." } }, { status: 401 })

  const body = await req.json().catch(() => null)
  const parsed = profileUpdateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "invalid_input", message: parsed.error.issues[0]?.message ?? "Invalid input." } }, { status: 400 })
  }
  await db.customer.update({
    where: { id: session.id },
    data: {
      name: parsed.data.name.trim(),
      phone: parsed.data.phone === undefined ? undefined : (parsed.data.phone === "" || parsed.data.phone === null ? null : parsed.data.phone),
      ...(parsed.data.marketingOptIn !== undefined ? { marketingOptIn: parsed.data.marketingOptIn } : {}),
    },
  })
  return NextResponse.json({ ok: true })
}
