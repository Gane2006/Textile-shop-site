import { NextResponse } from "next/server"
import { adminReviewModerationSchema } from "@/lib/validators"
import { requireRole, AuthError } from "@/lib/auth"
import { mutationGuard, clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { db } from "@/lib/db"
import { logger } from "@/lib/logger"

export const dynamic = "force-dynamic"

export async function PATCH(req: Request) {
  const guard = mutationGuard(req)
  if (!guard.ok) return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  const rl = await rateLimit("admin-reviews", clientIp(req), 60, 60)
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

  const body = await req.json().catch(() => null)
  const parsed = adminReviewModerationSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "invalid_input", message: parsed.error.issues[0]?.message ?? "Invalid input." } }, { status: 400 })
  }

  const review = await db.review.findUnique({ where: { id: parsed.data.reviewId }, select: { id: true, status: true } })
  if (!review) return NextResponse.json({ error: { code: "not_found", message: "Review not found." } }, { status: 404 })

  await db.review.update({ where: { id: review.id }, data: { status: parsed.data.status } })
  logger.info("admin.reviews.moderated", { reviewId: review.id, from: review.status, to: parsed.data.status, by: staff.id })
  return NextResponse.json({ ok: true })
}
