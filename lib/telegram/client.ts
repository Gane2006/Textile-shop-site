import "server-only"

import { env } from "@/lib/env"
import { logger } from "@/lib/logger"
import type {
  ReplyMarkup,
  TelegramApiResponse,
  TelegramFile,
  TelegramUpdate,
} from "@/lib/telegram/types"

// Thin, dependency-free Telegram Bot API client. Calls are server-side only;
// the token is never logged or returned to clients.

const API_BASE = "https://api.telegram.org"
const FILE_BASE = "https://api.telegram.org/file"

export class TelegramApiError extends Error {
  constructor(
    message: string,
    public readonly method: string,
    public readonly status: number,
  ) {
    super(message)
    this.name = "TelegramApiError"
  }
}

function token(): string {
  if (!env.TELEGRAM_BOT_TOKEN) throw new TelegramApiError("Telegram bot token is not configured.", "config", 0)
  return env.TELEGRAM_BOT_TOKEN
}

async function call<T>(method: string, payload?: Record<string, unknown>): Promise<T> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 20_000)
  try {
    const res = await fetch(`${API_BASE}/bot${token()}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload ?? {}),
      signal: controller.signal,
      cache: "no-store",
    })
    const body = (await res.json().catch(() => null)) as TelegramApiResponse<T> | null
    if (!res.ok || !body?.ok) {
      const description = body?.description ?? `Telegram API ${method} failed with HTTP ${res.status}`
      // Never include the request URL/token in logs or errors.
      logger.warn("telegram.api_error", { method, status: res.status, description })
      throw new TelegramApiError(description, method, res.status)
    }
    return body.result as T
  } finally {
    clearTimeout(timeout)
  }
}

export async function sendMessage(chatId: number | string, text: string, markup?: ReplyMarkup) {
  return call<{ message_id: number }>("sendMessage", {
    chat_id: chatId,
    text: text.slice(0, 4096),
    disable_web_page_preview: true,
    reply_markup: markup,
  })
}

export async function answerCallbackQuery(callbackQueryId: string, text?: string) {
  return call<boolean>("answerCallbackQuery", {
    callback_query_id: callbackQueryId,
    text: text?.slice(0, 200),
    show_alert: false,
  }).catch(() => false)
}

export async function sendChatAction(chatId: number | string, action = "typing") {
  return call<boolean>("sendChatAction", { chat_id: chatId, action }).catch(() => false)
}

export async function getFile(fileId: string): Promise<TelegramFile> {
  return call<TelegramFile>("getFile", { file_id: fileId })
}

/** Download a Telegram-hosted file into memory. Never persist this URL. */
export async function downloadTelegramFile(filePath: string): Promise<Buffer> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 30_000)
  try {
    const res = await fetch(`${FILE_BASE}/bot${token()}/${filePath}`, {
      signal: controller.signal,
      cache: "no-store",
    })
    if (!res.ok) throw new TelegramApiError(`Telegram file download failed (HTTP ${res.status}).`, "downloadFile", res.status)
    return Buffer.from(await res.arrayBuffer())
  } finally {
    clearTimeout(timeout)
  }
}

export async function getUpdates(offset: number, timeoutSeconds = 30): Promise<TelegramUpdate[]> {
  return call<TelegramUpdate[]>("getUpdates", {
    offset,
    timeout: timeoutSeconds,
    allowed_updates: ["message", "callback_query"],
  })
}

export async function setWebhook(url: string, secretToken: string) {
  return call<boolean>("setWebhook", {
    url,
    secret_token: secretToken,
    allowed_updates: ["message", "callback_query"],
    drop_pending_updates: false,
  })
}

export async function deleteWebhook() {
  return call<boolean>("deleteWebhook", { drop_pending_updates: false })
}

export async function getMe() {
  return call<{ id: number; username?: string; first_name: string }>("getMe")
}

export interface TelegramWebhookInfo {
  url: string
  has_custom_certificate: boolean
  pending_update_count: number
  last_error_date?: number
  last_error_message?: string
  max_connections?: number
}

export async function getWebhookInfo() {
  return call<TelegramWebhookInfo>("getWebhookInfo")
}
