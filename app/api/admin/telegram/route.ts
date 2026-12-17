import { NextResponse } from "next/server"
import { z } from "zod"
import { AuthError, requireRole } from "@/lib/auth"
import { db } from "@/lib/db"
import { env } from "@/lib/env"
import { clientIp, mutationGuard } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import * as tg from "@/lib/telegram/client"
import { getOwnerChatIds, isTelegramRuntimeEnabled } from "@/lib/telegram/security"
import { logger } from "@/lib/logger"

export const dynamic = "force-dynamic"

export type TelegramStatusBadge =
  | "Connected"
  | "Disconnected"
  | "Configuration required"
  | "Webhook error"

async function buildTelegramConsolePayload(verifyLive = true) {
  const tokenConfigured = Boolean(env.TELEGRAM_BOT_TOKEN)
  const envEnabled = env.TELEGRAM_BOT_ENABLED
  const runtimeEnabled = await isTelegramRuntimeEnabled()
  const ownerChatIds = getOwnerChatIds()
  const webhookSecretConfigured = Boolean(env.TELEGRAM_WEBHOOK_SECRET)

  let botInfo: { id: number; username?: string; first_name: string } | null = null
  let webhookInfo: tg.TelegramWebhookInfo | null = null
  let liveError: string | null = null

  if (tokenConfigured && verifyLive) {
    try {
      const [me, wh] = await Promise.all([tg.getMe(), tg.getWebhookInfo()])
      botInfo = me
      webhookInfo = wh
    } catch (err) {
      liveError = err instanceof Error ? err.message : String(err)
    }
  }

  const [lastSuccessSetting, lastErrorSetting, telegramProductsCount, activityLogs] = await Promise.all([
    db.systemSetting.findUnique({ where: { key: "telegram_last_success_at" } }).catch(() => null),
    db.systemSetting.findUnique({ where: { key: "telegram_last_error" } }).catch(() => null),
    db.product.count({ where: { createdVia: "telegram" } }),
    db.activityLog.findMany({
      where: { actorType: "telegram" },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ])

  let status: TelegramStatusBadge = "Disconnected"
  if (!tokenConfigured || ownerChatIds.length === 0) {
    status = "Configuration required"
  } else if (!runtimeEnabled) {
    status = "Disconnected"
  } else if (liveError || webhookInfo?.last_error_message) {
    status = "Webhook error"
  } else if (botInfo) {
    status = "Connected"
  }

  return {
    status,
    tokenConfigured,
    envEnabled,
    runtimeEnabled,
    webhookSecretConfigured,
    ownerChatIds: ownerChatIds.map((id) => String(id)),
    bot: botInfo
      ? {
          id: botInfo.id,
          username: botInfo.username ?? null,
          firstName: botInfo.first_name,
        }
      : null,
    webhook: webhookInfo
      ? {
          urlSet: Boolean(webhookInfo.url),
          url: webhookInfo.url || null,
          pendingUpdateCount: webhookInfo.pending_update_count,
          lastErrorDate: webhookInfo.last_error_date ? new Date(webhookInfo.last_error_date * 1000).toISOString() : null,
          lastErrorMessage: webhookInfo.last_error_message ?? null,
        }
      : null,
    lastSuccessfulUpdateAt: lastSuccessSetting?.value ?? null,
    lastError: liveError ?? webhookInfo?.last_error_message ?? lastErrorSetting?.value ?? null,
    totalTelegramProducts: telegramProductsCount,
    activityLogs: activityLogs.map((l) => ({
      id: l.id,
      createdAt: l.createdAt.toISOString(),
      actorId: l.actorId,
      action: l.action,
      entityType: l.entityType,
      entityId: l.entityId,
      meta: l.meta,
    })),
  }
}

export async function GET(req: Request) {
  const limit = await rateLimit("admin-telegram-get", clientIp(req), 60, 60)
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

  const payload = await buildTelegramConsolePayload(true)
  return NextResponse.json(payload)
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("verify") }),
  z.object({ action: z.literal("check_webhook") }),
  z.object({ action: z.literal("toggle"), enabled: z.boolean() }),
])

export async function POST(req: Request) {
  const guard = mutationGuard(req)
  if (!guard.ok) {
    return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  }

  const limit = await rateLimit("admin-telegram-post", clientIp(req), 30, 60)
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
  const parsed = actionSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "invalid_input", message: "Invalid action." } }, { status: 400 })
  }

  if (parsed.data.action === "toggle") {
    await db.systemSetting.upsert({
      where: { key: "telegram_bot_enabled" },
      create: { key: "telegram_bot_enabled", value: parsed.data.enabled ? "true" : "false" },
      update: { value: parsed.data.enabled ? "true" : "false" },
    })
    await db.activityLog.create({
      data: {
        actorType: "telegram",
        actorId: staff.email,
        action: parsed.data.enabled ? "telegram.integration_enabled" : "telegram.integration_disabled",
        entityType: "telegram",
        meta: { by: staff.id, result: "success" },
      },
    })
    logger.info("admin.telegram.toggle", { by: staff.id, enabled: parsed.data.enabled })
  }

  const payload = await buildTelegramConsolePayload(true)
  return NextResponse.json(payload)
}
