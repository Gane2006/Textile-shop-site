import { NextResponse } from "next/server"

import { env } from "@/lib/env"
import { logger } from "@/lib/logger"
import { handleTelegramUpdate, runTelegramHousekeeping } from "@/lib/telegram/conversation"
import { isTelegramRuntimeEnabled, verifyWebhookSecret } from "@/lib/telegram/security"
import { db } from "@/lib/db"
import type { TelegramUpdate } from "@/lib/telegram/types"

// Telegram delivers updates here. Authentication is the secret token set on the
// webhook (X-Telegram-Bot-Api-Secret-Token), not the admin session cookie.
export const dynamic = "force-dynamic"
export const runtime = "nodejs"

export async function GET() {
  return NextResponse.json({ ok: true, enabled: env.telegramEnabled })
}

export async function POST(req: Request) {
  // Emergency kill switch or admin console pause: acknowledge but do nothing when disabled.
  if (!(await isTelegramRuntimeEnabled())) {
    return NextResponse.json({ ok: true, disabled: true })
  }

  if (!verifyWebhookSecret(req.headers.get("x-telegram-bot-api-secret-token"))) {
    logger.warn("telegram.webhook_unauthorized", {
      ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    })
    return NextResponse.json({ ok: false }, { status: 401 })
  }

  const update = (await req.json().catch(() => null)) as TelegramUpdate | null
  if (!update || typeof update.update_id !== "number") {
    return NextResponse.json({ ok: false }, { status: 400 })
  }

  try {
    await handleTelegramUpdate(update)
    await db.systemSetting
      .upsert({
        where: { key: "telegram_last_success_at" },
        create: { key: "telegram_last_success_at", value: new Date().toISOString() },
        update: { value: new Date().toISOString() },
      })
      .catch(() => {})
    if (Math.random() < 0.02) await runTelegramHousekeeping()
    return NextResponse.json({ ok: true })
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error)
    await db.systemSetting
      .upsert({
        where: { key: "telegram_last_error" },
        create: { key: "telegram_last_error", value: errMsg.slice(0, 500) },
        update: { value: errMsg.slice(0, 500) },
      })
      .catch(() => {})
    logger.error("telegram.webhook_failed", {
      updateId: update.update_id,
      error: errMsg,
    })
    // Non-2xx makes Telegram retry. The dedupe claim is released on failure.
    return NextResponse.json({ ok: false }, { status: 500 })
  }
}
