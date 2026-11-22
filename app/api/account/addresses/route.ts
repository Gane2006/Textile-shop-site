import { NextResponse } from "next/server"
import { addressInputSchema } from "@/lib/validators"
import { getSessionCustomer } from "@/lib/auth"
import { mutationGuard, clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { db } from "@/lib/db"

export const dynamic = "force-dynamic"

export async function GET() {
  const session = await getSessionCustomer()
  if (!session) return NextResponse.json({ error: { code: "not_authenticated", message: "Please sign in." } }, { status: 401 })
  const addresses = await db.address.findMany({ where: { customerId: session.id }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] })
  return NextResponse.json({ addresses })
}

export async function POST(req: Request) {
  const guard = mutationGuard(req)
  if (!guard.ok) return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  const rl = await rateLimit("addresses", clientIp(req), 20, 3600)
  if (!rl.allowed) return NextResponse.json({ error: { code: "rate_limited", message: "Too many attempts." } }, { status: 429 })
  const session = await getSessionCustomer()
  if (!session) return NextResponse.json({ error: { code: "not_authenticated", message: "Please sign in." } }, { status: 401 })

  const body = await req.json().catch(() => null)
  const parsed = addressInputSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "invalid_input", message: parsed.error.issues[0]?.message ?? "Invalid address." } }, { status: 400 })
  }
  const count = await db.address.count({ where: { customerId: session.id } })
  if (count >= 10) return NextResponse.json({ error: { code: "limit", message: "You can save up to 10 addresses." } }, { status: 400 })

  const address = await db.$transaction(async (tx) => {
    if (parsed.data.isDefault) {
      await tx.address.updateMany({ where: { customerId: session.id }, data: { isDefault: false } })
    }
    return tx.address.create({ data: { ...parsed.data, customerId: session.id, label: parsed.data.label || "Home" } })
  })
  return NextResponse.json({ address }, { status: 201 })
}
