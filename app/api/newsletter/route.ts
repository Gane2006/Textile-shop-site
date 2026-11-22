import { NextResponse } from "next/server"
import { randomBytes } from "node:crypto"
import { db } from "@/lib/db"
import { mutationGuard, clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { newsletterSchema } from "@/lib/validators"
import { jsonError } from "@/app/api/cart/helper"
import { logger } from "@/lib/logger"

export const dynamic = "force-dynamic"

export async function POST(req: Request) {
  const guard = mutationGuard(req)
  if (!guard.ok) return jsonError(guard.error, "Request not allowed.", guard.status)
  const limit = await rateLimit("newsletter", clientIp(req), 5, 3600)
  if (!limit.allowed) return jsonError("rate_limited", "Too many attempts — try again later.", 429)

  const body = await req.json().catch(() => null)
  const parsed = newsletterSchema.safeParse(body)
  if (!parsed.success) return jsonError("invalid_email", "Enter a valid email address.", 400)

  const email = parsed.data.email.trim().toLowerCase()
  try {
    await db.newsletterSubscriber.upsert({
      where: { email },
      create: { email, unsubscribeToken: randomBytes(24).toString("base64url") },
      update: {}, // idempotent — re-subscribing never overwrites the token
    })
    return NextResponse.json({ ok: true })
  } catch (error) {
    logger.error("newsletter.failed", { error: error instanceof Error ? error.message : String(error) })
    return jsonError("internal", "Could not subscribe right now. Please try again.", 500)
  }
}
