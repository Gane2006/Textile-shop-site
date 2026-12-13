import "server-only"

import type { Prisma } from "@prisma/client"

import { db } from "@/lib/db"

export interface UploadedImage {
  url: string
  publicId?: string
  localPath?: string
}

export interface PendingProductUpdate {
  name?: string
  description?: string
  sellingPriceInr?: number
  originalPriceInr?: number | null
  categoryId?: string
  status?: string
  newImages?: UploadedImage[]
  removeImages?: boolean
}

export interface TelegramDraft {
  photos: UploadedImage[]
  name?: string
  categoryId?: string
  categoryName?: string
  subcategory?: string | null
  description?: string
  sellingPriceInr?: number
  originalPriceInr?: number | null
  colors: string[]
  sizes: string[]
  stock: Record<string, Record<string, number>>
  stockColorIndex?: number
  returnToPreview?: boolean

  // Update-product flow
  productId?: string
  pendingUpdate?: PendingProductUpdate

  // Stock update flow
  stockProductId?: string
  stockTarget?: {
    type: "cell" | "variant" | "product"
    id?: string
    label: string
    current: number
  }
  proposedStock?: number

  // Generic short-lived UI state
  searchResults?: Array<{ id: string; name: string; sku: string }>
  resumeStep?: string
}

export const SESSION_TTL_MS = 30 * 60 * 1000

export function emptyDraft(): TelegramDraft {
  return { photos: [], colors: [], sizes: [], stock: {} }
}

function parseDraft(value: Prisma.JsonValue | null | undefined): TelegramDraft {
  if (!value || typeof value !== "object" || Array.isArray(value)) return emptyDraft()
  return { ...emptyDraft(), ...(value as unknown as TelegramDraft) }
}

export function draftFromSession(session: { sessionData: Prisma.JsonValue | null } | null): TelegramDraft {
  return parseDraft(session?.sessionData)
}

export async function getSession(telegramUserId: string) {
  const session = await db.telegramSession.findUnique({ where: { telegramUserId } })
  if (!session) return null
  if (session.expiresAt <= new Date()) {
    await db.telegramSession.delete({ where: { telegramUserId } }).catch(() => {})
    return null
  }
  return session
}

export async function loadDraft(telegramUserId: string): Promise<TelegramDraft> {
  const session = await getSession(telegramUserId)
  return parseDraft(session?.sessionData)
}

export async function saveSession(input: {
  telegramUserId: string
  chatId: string
  step: string
  draft: TelegramDraft
  ttlMs?: number
}) {
  const expiresAt = new Date(Date.now() + (input.ttlMs ?? SESSION_TTL_MS))
  return db.telegramSession.upsert({
    where: { telegramUserId: input.telegramUserId },
    create: {
      telegramUserId: input.telegramUserId,
      chatId: input.chatId,
      step: input.step,
      sessionData: input.draft as unknown as Prisma.InputJsonValue,
      expiresAt,
    },
    update: {
      chatId: input.chatId,
      step: input.step,
      sessionData: input.draft as unknown as Prisma.InputJsonValue,
      expiresAt,
    },
  })
}

export async function updateDraft(
  telegramUserId: string,
  chatId: string,
  step: string,
  patch: Partial<TelegramDraft>,
) {
  const draft = { ...(await loadDraft(telegramUserId)), ...patch }
  await saveSession({ telegramUserId, chatId, step, draft })
  return draft
}

export async function clearSession(telegramUserId: string) {
  await db.telegramSession.deleteMany({ where: { telegramUserId } })
}

/**
 * Claims an update id for idempotent processing. Returns false when the same
 * Telegram update has already been handled (retries, duplicate deliveries).
 */
export async function claimUpdate(updateId: number): Promise<boolean> {
  try {
    await db.telegramUpdate.create({ data: { updateId: BigInt(updateId) } })
    return true
  } catch (error) {
    const code = (error as { code?: string })?.code
    if (code === "P2002") return false
    throw error
  }
}

/** Housekeeping used by webhook/polling entry points. */
export async function sweepExpiredTelegramSessions() {
  await db.telegramSession.deleteMany({ where: { expiresAt: { lte: new Date() } } }).catch(() => {})
}
