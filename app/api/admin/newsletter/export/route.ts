import { NextResponse } from "next/server"
import type { Prisma } from "@prisma/client"

import { AuthError, requireRole } from "@/lib/auth"
import { clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { db } from "@/lib/db"
import { logger } from "@/lib/logger"

export const dynamic = "force-dynamic"

function csvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value)
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw
  return `"${safe.replaceAll('"', '""')}"`
}

export async function GET(req: Request) {
  const limit = await rateLimit("admin-newsletter-export", clientIp(req), 10, 60)
  if (!limit.allowed) {
    return NextResponse.json({ error: { code: "rate_limited", message: "Too many requests." } }, { status: 429 })
  }

  let staff
  try {
    staff = await requireRole("staff", "admin")
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.code === "not_authenticated" ? 401 : 403 },
      )
    }
    throw error
  }

  const status = new URL(req.url).searchParams.get("status")
  const where: Prisma.NewsletterSubscriberWhereInput =
    status === "active" ? { marketingOptIn: true } : status === "unsubscribed" ? { marketingOptIn: false } : {}

  const subscribers = await db.newsletterSubscriber.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 5_000,
    select: { email: true, marketingOptIn: true, createdAt: true },
  })

  const lines = [
    ["Email", "Subscription status", "Subscribed at (UTC)"].map(csvCell).join(","),
    ...subscribers.map((subscriber) =>
      [subscriber.email, subscriber.marketingOptIn ? "subscribed" : "unsubscribed", subscriber.createdAt.toISOString()]
        .map(csvCell)
        .join(","),
    ),
  ]

  logger.info("admin.newsletter.exported", { staffId: staff.id, count: subscribers.length, status: status ?? "all" })

  return new NextResponse(`\uFEFF${lines.join("\r\n")}\r\n`, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="lakshimi-textiles-newsletter-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
