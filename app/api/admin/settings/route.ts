import { NextResponse } from "next/server"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { AuthError, requireRole } from "@/lib/auth"
import { db } from "@/lib/db"
import { clientIp, mutationGuard } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { getAdminSettings } from "@/lib/settings"
import { logger } from "@/lib/logger"

export const dynamic = "force-dynamic"

const settingsSchema = z.object({
  shopName: z.string().trim().min(2, "Shop name must be at least 2 characters.").max(80),
  consoleName: z.string().trim().min(2, "Console name must be at least 2 characters.").max(60),
  shopTimezone: z.string().trim().min(2).max(60).refine((tz) => {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: tz })
      return true
    } catch {
      return false
    }
  }, "Invalid IANA timezone."),
  supportInbox: z.string().trim().email("Enter a valid support email address.").max(120),
  lowStockThreshold: z.coerce.number().int().min(1).max(500),
  slowMovingDays: z.coerce.number().int().min(1).max(365),
  telegramBotEnabled: z.boolean(),
})

export async function GET(req: Request) {
  const limit = await rateLimit("admin-settings-get", clientIp(req), 60, 60)
  if (!limit.allowed) {
    return NextResponse.json({ error: { code: "rate_limited", message: "Too many requests." } }, { status: 429 })
  }

  try {
    await requireRole("staff", "admin")
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.code === "not_authenticated" ? 401 : 403 },
      )
    }
    throw error
  }

  const settings = await getAdminSettings()
  return NextResponse.json(settings)
}

export async function PATCH(req: Request) {
  const guard = mutationGuard(req)
  if (!guard.ok) {
    return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  }

  const limit = await rateLimit("admin-settings-patch", clientIp(req), 30, 60)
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

  const body = await req.json().catch(() => null)
  const parsed = settingsSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "invalid_input", message: parsed.error.issues[0]?.message ?? "Invalid settings." } },
      { status: 400 },
    )
  }

  const entries: Array<[string, string]> = [
    ["shop_name", parsed.data.shopName],
    ["console_name", parsed.data.consoleName],
    ["shop_timezone", parsed.data.shopTimezone],
    ["support_inbox", parsed.data.supportInbox],
    ["low_stock_threshold", String(parsed.data.lowStockThreshold)],
    ["slow_moving_days", String(parsed.data.slowMovingDays)],
    ["telegram_bot_enabled", parsed.data.telegramBotEnabled ? "true" : "false"],
  ]

  await Promise.all(
    entries.map(([key, value]) =>
      db.systemSetting.upsert({
        where: { key },
        create: { key, value },
        update: { value },
      }),
    ),
  )

  revalidatePath("/admin", "layout")
  logger.info("admin.settings.updated", { by: staff.id, shopName: parsed.data.shopName })

  const updated = await getAdminSettings()
  return NextResponse.json(updated)
}
