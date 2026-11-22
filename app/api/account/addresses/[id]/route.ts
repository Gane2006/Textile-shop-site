import { NextResponse } from "next/server"
import { addressInputSchema } from "@/lib/validators"
import { getSessionCustomer } from "@/lib/auth"
import { mutationGuard, clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { db } from "@/lib/db"

export const dynamic = "force-dynamic"

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = mutationGuard(req)
  if (!guard.ok) return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  const rl = await rateLimit("addresses", clientIp(req), 30, 3600)
  if (!rl.allowed) return NextResponse.json({ error: { code: "rate_limited", message: "Too many attempts." } }, { status: 429 })
  const session = await getSessionCustomer()
  if (!session) return NextResponse.json({ error: { code: "not_authenticated", message: "Please sign in." } }, { status: 401 })
  const { id } = await params

  const existing = await db.address.findFirst({ where: { id, customerId: session.id } })
  if (!existing) return NextResponse.json({ error: { code: "not_found", message: "Address not found." } }, { status: 404 })

  const body = await req.json().catch(() => null)
  const parsed = addressInputSchema.partial().safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "invalid_input", message: parsed.error.issues[0]?.message ?? "Invalid address." } }, { status: 400 })
  }

  const address = await db.$transaction(async (tx) => {
    if (parsed.data.isDefault) {
      await tx.address.updateMany({ where: { customerId: session.id }, data: { isDefault: false } })
    }
    return tx.address.update({ where: { id }, data: parsed.data })
  })
  return NextResponse.json({ address })
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = mutationGuard(req)
  if (!guard.ok) return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  const session = await getSessionCustomer()
  if (!session) return NextResponse.json({ error: { code: "not_authenticated", message: "Please sign in." } }, { status: 401 })
  const { id } = await params
  const existing = await db.address.findFirst({ where: { id, customerId: session.id } })
  if (!existing) return NextResponse.json({ error: { code: "not_found", message: "Address not found." } }, { status: 404 })
  await db.address.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}
