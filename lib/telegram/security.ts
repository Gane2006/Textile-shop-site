import "server-only"

import { timingSafeEqual } from "node:crypto"

import { db } from "@/lib/db"
import { env } from "@/lib/env"

export function getOwnerChatIds(): number[] {
  return env.TELEGRAM_OWNER_CHAT_IDS.split(/[\s,;]+/)
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => Number(value))
    .filter((value) => Number.isSafeInteger(value))
}

export function ownerAllowlistConfigured(): boolean {
  return getOwnerChatIds().length > 0
}

export function isOwnerChat(chatId: number): boolean {
  return getOwnerChatIds().includes(chatId)
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  if (left.length !== right.length) return false
  return timingSafeEqual(left, right)
}

/**
 * Telegram sends the configured secret in this header on every webhook call.
 * In production a missing secret configuration fails closed.
 */
export function verifyWebhookSecret(provided: string | null): boolean {
  if (!env.TELEGRAM_WEBHOOK_SECRET) return !env.isProd
  if (!provided) return false
  return safeEqual(provided, env.TELEGRAM_WEBHOOK_SECRET)
}

export async function isTelegramRuntimeEnabled(): Promise<boolean> {
  if (!env.telegramEnabled) return false
  const setting = await db.systemSetting
    .findUnique({ where: { key: "telegram_bot_enabled" } })
    .catch(() => null)
  if (!setting) return true
  return setting.value !== "false"
}
