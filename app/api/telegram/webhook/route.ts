import { NextResponse } from "next/server"

import { env } from "@/lib/env"
import { logger } from "@/lib/logger"
import { handleTelegramUpdate, runTelegramHousekeeping } from "@/lib/telegram/conversation"
import { verifyWebhookSecret } from "@/lib/telegram/security"
import type { TelegramUpdate } from "@/lib/telegram/types"

// Telegram delivers updates here. Authentication is the secret token set on the
// webhook (X-Telegram-Bot-Api-Secret-Token), not the admin session cookie.
export const dynamic = "force-dynamic"
export const runtime = "nodejs"

export async function GET() {
  return NextResponse.json({ ok: true, enabled: env.telegramEnabled })
}

export async function POST(req: Request) {
  // Emergency kill switch: acknowledge but do nothing when disabled.
  if (!env.telegramEnabled) {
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
    if (Math.random() < 0.02) await runTelegramHousekeeping()
    return NextResponse.json({ ok: true })
  } catch (error) {
    logger.error("telegram.webhook_failed", {
      updateId: update.update_id,
      error: error instanceof Error ? error.message : String(error),
    })
    // Non-2xx makes Telegram retry. The dedupe claim is released on failure.
    return NextResponse.json({ ok: false }, { status: 500 })
  }
}
