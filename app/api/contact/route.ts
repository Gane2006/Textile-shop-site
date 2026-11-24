import { NextResponse } from "next/server"
import { z } from "zod"
import { mutationGuard, clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { sendEmail } from "@/lib/email"
import { escapeHtml } from "@/lib/email-templates"
import { getSessionCustomer } from "@/lib/auth"
import { logger } from "@/lib/logger"

export const dynamic = "force-dynamic"

const contactSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email().max(254),
  topic: z.enum(["order", "fit", "returns", "product", "privacy", "other"]),
  message: z.string().trim().min(10).max(4000),
})

const TOPIC_LABEL: Record<string, string> = {
  order: "Order issue",
  fit: "Fit & sizing",
  returns: "Returns & exchanges",
  product: "Product question",
  privacy: "Privacy request",
  other: "Other",
}

export async function POST(req: Request) {
  const guard = mutationGuard(req)
  if (!guard.ok) return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  const rl = await rateLimit("contact", clientIp(req), 5, 3600)
  if (!rl.allowed) return NextResponse.json({ error: { code: "rate_limited", message: "Too many messages. We answer within 1–2 business days — please wait." } }, { status: 429 })

  const body = await req.json().catch(() => null)
  const parsed = contactSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "invalid_input", message: parsed.error.issues[0]?.message ?? "Invalid message." } }, { status: 400 })
  }
  const { name, email, topic, message } = parsed.data
  const session = await getSessionCustomer().catch(() => null)

  const inbox = process.env.SUPPORT_INBOX ?? "support@ember.example"
  await sendEmail({
    to: inbox,
    subject: `[Contact: ${TOPIC_LABEL[topic]}] ${name.slice(0, 80)}`,
    html: `<p><strong>From:</strong> ${escapeHtml(name)} &lt;${escapeHtml(email)}&gt;${session ? ` (account: ${escapeHtml(session.id)})` : " (guest)"}</p><p><strong>Topic:</strong> ${escapeHtml(TOPIC_LABEL[topic])}</p><p><strong>Message:</strong></p><p>${escapeHtml(message).replace(/\n/g, "<br/>")}</p>`,
    text: `From: ${name} <${email}>\nTopic: ${TOPIC_LABEL[topic]}\n\n${message}`,
  })
  // Courtesy auto-reply so the sender knows it landed.
  await sendEmail({
    to: email,
    subject: "We got your message — Lakshimi Textiles Support",
    html: `<p>Hi ${escapeHtml(name.split(" ")[0] ?? name)},</p><p>Thanks for reaching out. Our team answers within 1–2 business days. For order-specific requests, your order number speeds things up — you can find it in <a href="/account/orders">your account</a>.</p><p>— Lakshimi Textiles Support</p>`,
    text: `Hi ${name.split(" ")[0] ?? name}, thanks for reaching out. We answer within 1–2 business days.`,
  }).catch(() => undefined)

  logger.info("contact.received", { topic, accountId: session?.id ?? null })
  return NextResponse.json({ ok: true })
}
