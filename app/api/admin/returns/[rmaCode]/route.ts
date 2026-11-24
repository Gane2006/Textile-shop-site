import { NextResponse } from "next/server"
import { z } from "zod"
import { requireRole, AuthError } from "@/lib/auth"
import { mutationGuard, clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { approveReturn, markReceived, completeReturn, denyReturn, ReturnError } from "@/lib/returns"
import { logger } from "@/lib/logger"

export const dynamic = "force-dynamic"

const reviewNote = z.string().trim().min(3, "Add a short staff note (at least 3 characters).").max(500)

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve"), note: reviewNote.optional() }),
  z.object({ action: z.literal("receive"), note: reviewNote.optional() }),
  z.object({ action: z.literal("complete"), note: reviewNote.optional() }),
  z.object({ action: z.literal("deny"), note: reviewNote }),
])

export async function POST(req: Request, { params }: { params: Promise<{ rmaCode: string }> }) {
  const guard = mutationGuard(req)
  if (!guard.ok) return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  const rl = await rateLimit("admin-returns", clientIp(req), 60, 60)
  if (!rl.allowed) return NextResponse.json({ error: { code: "rate_limited", message: "Too many requests." } }, { status: 429 })

  let staff
  try {
    staff = await requireRole("staff", "admin")
  } catch (error) {
    if (error instanceof AuthError) {
      const status = error.code === "not_authenticated" ? 401 : 403
      return NextResponse.json({ error: { code: error.code, message: error.message } }, { status })
    }
    throw error
  }

  const { rmaCode } = await params
  if (!/^RMA-[A-Z0-9]{6}$/.test(rmaCode)) {
    return NextResponse.json({ error: { code: "invalid_input", message: "Invalid RMA code." } }, { status: 400 })
  }

  const body = await req.json().catch(() => null)
  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "invalid_input", message: parsed.error.issues[0]?.message ?? "Invalid input." } }, { status: 400 })
  }

  try {
    switch (parsed.data.action) {
      case "approve": await approveReturn(rmaCode); break
      case "receive": await markReceived(rmaCode); break
      case "complete": await completeReturn(rmaCode); break
      case "deny": await denyReturn(rmaCode, parsed.data.note); break
    }
  } catch (error) {
    if (error instanceof ReturnError) {
      const status = error.code === "not_found" ? 404 : 400
      return NextResponse.json({ error: { code: error.code, message: error.message } }, { status })
    }
    throw error
  }

  logger.info("admin.returns.transition", {
    rmaCode,
    action: parsed.data.action,
    by: staff.id,
    staffNote: "note" in parsed.data ? parsed.data.note : undefined,
  })
  return NextResponse.json({ ok: true })
}
