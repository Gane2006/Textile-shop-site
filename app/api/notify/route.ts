import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { mutationGuard, clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { notifyMeSchema } from "@/lib/validators"
import { jsonError } from "@/app/api/cart/helper"
import { sendEmail } from "@/lib/email"
import { logger } from "@/lib/logger"

export const dynamic = "force-dynamic"

export async function POST(req: Request) {
  const guard = mutationGuard(req)
  if (!guard.ok) return jsonError(guard.error, "Request not allowed.", guard.status)
  const limit = await rateLimit("notify", clientIp(req), 5, 3600)
  if (!limit.allowed) return jsonError("rate_limited", "Too many requests — try again later.", 429)

  const body = await req.json().catch(() => null)
  const parsed = notifyMeSchema.safeParse(body)
  if (!parsed.success) return jsonError("invalid_input", "Enter a valid email.", 400)

  const { productId } = parsed.data
  const email = parsed.data.email.trim().toLowerCase()
  const product = await db.product.findUnique({ where: { id: productId }, select: { id: true, name: true, stock: true } })
  if (!product) return jsonError("product_not_found", "That product no longer exists.", 404)

  try {
    await db.notifyRequest.create({ data: { productId, email } })
  } catch {
    // unique constraint → already on the list; treat as idempotent success
    return NextResponse.json({ ok: true, alreadyRegistered: true })
  }

  // Confirmation email (goes to outbox in dev, Resend in prod)
  await sendEmail({
    to: email,
    subject: `We'll email you when ${product.name} is back`,
    html: `<p>Hi,</p><p>Thanks — we'll notify you as soon as <strong>${escapeHtml(product.name)}</strong> is back in stock.</p><p>— Lakshimi Textiles</p>`,
    text: `We'll notify you when ${product.name} is back in stock. — Lakshimi Textiles`,
  })

  logger.info("notify.registered", { productId })
  return NextResponse.json({ ok: true })
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)
