import { NextResponse } from "next/server"
import { z } from "zod"
import { requireRole, AuthError } from "@/lib/auth"
import { mutationGuard, clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { db } from "@/lib/db"
import { logger } from "@/lib/logger"

export const dynamic = "force-dynamic"

// Admin-only role management. Guards against lockout: an admin cannot demote
// themselves, and the last remaining admin cannot be demoted.
export async function PATCH(req: Request) {
  const guard = mutationGuard(req)
  if (!guard.ok) return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  const rl = await rateLimit("admin-team", clientIp(req), 30, 3600)
  if (!rl.allowed) return NextResponse.json({ error: { code: "rate_limited", message: "Too many attempts." } }, { status: 429 })

  let admin
  try {
    admin = await requireRole("admin")
  } catch (error) {
    if (error instanceof AuthError) {
      const status = error.code === "not_authenticated" ? 401 : 403
      return NextResponse.json({ error: { code: error.code, message: error.message } }, { status })
    }
    throw error
  }

  const bodySchema = z.union([
    z.object({ customerId: z.string().min(1).max(64), role: z.enum(["customer", "staff", "admin"]) }),
    z.object({ email: z.email().max(254), role: z.enum(["staff", "admin"]) }),
  ])
  const body = await req.json().catch(() => null)
  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "invalid_input", message: "Provide a customerId (any role) or an email (promote to staff/admin)." } }, { status: 400 })
  }
  const role = parsed.data.role
  const target = "email" in parsed.data
    ? await db.customer.findUnique({ where: { email: parsed.data.email.toLowerCase().trim() }, select: { id: true, role: true, email: true } })
    : await db.customer.findUnique({ where: { id: parsed.data.customerId }, select: { id: true, role: true, email: true } })

  if (!target) return NextResponse.json({ error: { code: "not_found", message: "No account with that email/id." } }, { status: 404 })
  if (target.id === admin.id) {
    return NextResponse.json({ error: { code: "self_demotion", message: "You can't change your own role." } }, { status: 400 })
  }

  if (target.role === "admin" && role !== "admin") {
    const admins = await db.customer.count({ where: { role: "admin" } })
    if (admins <= 1) {
      return NextResponse.json({ error: { code: "last_admin", message: "Cannot demote the last admin." } }, { status: 400 })
    }
  }

  await db.customer.update({ where: { id: target.id }, data: { role } })
  // Role changed — every existing session is stale trust; force re-authentication.
  await db.session.deleteMany({ where: { customerId: target.id } })

  logger.info("admin.team.role_updated", { customerId: target.id, email: target.email, from: target.role, to: role, by: admin.id })
  return NextResponse.json({ ok: true })
}
