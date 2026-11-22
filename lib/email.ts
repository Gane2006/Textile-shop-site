import "server-only"
import { db } from "@/lib/db"
import { env } from "@/lib/env"
import { logger } from "@/lib/logger"

// Transactional email. Production path: Resend HTTPS API (no SDK needed).
// When RESEND_API_KEY is unset we DO NOT pretend to send: the email is
// persisted to the OutboxEmail table and logged, which lets local/dev/CI
// exercise the full flow with zero external dependencies. Every send attempt
// is recorded for audit.

export interface EmailMessage {
  to: string
  subject: string
  html: string
  text: string
}

export async function sendEmail(message: EmailMessage): Promise<{ delivered: boolean; id: string }> {
  // Persist first — the outbox is the audit trail even if the process dies after send.
  const outbox = await db.outboxEmail.create({
    data: { to: message.to, subject: message.subject, html: message.html, text: message.text, status: "queued" },
  })

  if (!env.emailEnabled) {
    await db.outboxEmail.update({ where: { id: outbox.id }, data: { status: "queued" } })
    logger.warn("email.outbox_only", { to: message.to, subject: message.subject, outboxId: outbox.id })
    return { delivered: false, id: outbox.id }
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.EMAIL_FROM, to: [message.to], subject: message.subject, html: message.html, text: message.text }),
    })
    if (!res.ok) {
      const body = await res.text()
      await db.outboxEmail.update({ where: { id: outbox.id }, data: { status: "failed", error: `${res.status}: ${body.slice(0, 500)}` } })
      logger.error("email.send_failed", { to: message.to, status: res.status, outboxId: outbox.id })
      return { delivered: false, id: outbox.id }
    }
    await db.outboxEmail.update({ where: { id: outbox.id }, data: { status: "sent", sentAt: new Date() } })
    return { delivered: true, id: outbox.id }
  } catch (error) {
    await db.outboxEmail.update({ where: { id: outbox.id }, data: { status: "failed", error: error instanceof Error ? error.message : String(error) } })
    logger.error("email.exception", { to: message.to, outboxId: outbox.id })
    return { delivered: false, id: outbox.id }
  }
}
