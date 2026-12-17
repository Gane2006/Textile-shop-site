import "server-only"

import { env } from "@/lib/env"
import { db } from "@/lib/db"
import { logger } from "@/lib/logger"
import { rateLimit } from "@/lib/rate-limit"
import { deleteUploadedImage, ImageUploadError, uploadProductImage } from "@/lib/cloudinary"
import * as tg from "@/lib/telegram/client"
import * as kb from "@/lib/telegram/keyboards"
import * as svc from "@/lib/telegram/product-service"
import { isOwnerChat, ownerAllowlistConfigured } from "@/lib/telegram/security"
import {
  claimUpdate,
  clearSession,
  draftFromSession,
  emptyDraft,
  getSession,
  loadDraft,
  saveSession,
  sweepExpiredTelegramSessions,
  type TelegramDraft,
} from "@/lib/telegram/state"
import type { TelegramCallbackQuery, TelegramMessage, TelegramUpdate } from "@/lib/telegram/types"

// Conversational product management over Telegram. The handler is deliberately
// transport-agnostic: the webhook route and the local long-polling script both
// call `handleTelegramUpdate`.

const MAX_PHOTOS = 8
const PHOTO_STEPS = new Set(["add:photos", "add:edit:photos", "upd:photos"])

async function reply(chatId: number, text: string, markup?: Parameters<typeof tg.sendMessage>[2]) {
  try {
    await tg.sendMessage(chatId, text, markup)
  } catch (error) {
    logger.warn("telegram.send_failed", {
      chatId,
      error: error instanceof Error ? error.message : String(error),
    })
  }
}

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value
}

function mainMenu() {
  return kb.mainMenuKeyboard
}

function welcomeText(): string {
  return [
    "👋 Lakshmi Textiles — product manager",
    "",
    "I can add products, update details, adjust stock, search the catalogue and unpublish products.",
    "Everything I change is reflected on the storefront and in the admin dashboard immediately.",
    "",
    "Choose an action below, or send /help.",
  ].join("\n")
}

function helpText(): string {
  return [
    "❓ Commands",
    "",
    "/addproduct — add a product with photos, prices, colours, sizes and stock",
    "/updateproduct — edit name, description, price, category, status or photos",
    "/stock — change stock for a product variation",
    "/findproduct — search products by name or SKU",
    "/unpublish — hide a product from the storefront",
    "/cancel — abandon the current flow",
    "",
    "You can also use the buttons below. I never ask for passwords, OTPs or card details.",
  ].join("\n")
}

function stockLine(draft: TelegramDraft): string {
  if (!draft.colors.length || !draft.sizes.length) return "—"
  return svc
    .draftStockSummary(draft)
    .split("\n")
    .map((line) => `  ${line}`)
    .join("\n")
}

function previewText(draft: TelegramDraft): string {
  const original = draft.originalPriceInr != null ? `₹${draft.originalPriceInr}` : "—"
  return [
    "📋 Product preview",
    "",
    `Name: ${draft.name ?? "—"}`,
    `Category: ${draft.categoryName ?? "—"}${draft.subcategory ? ` / ${draft.subcategory}` : ""}`,
    `Description: ${truncate(draft.description ?? "—", 220)}`,
    `Selling price: ₹${draft.sellingPriceInr ?? "—"}`,
    `Original price: ${original}`,
    `Colours: ${draft.colors.join(", ") || "—"}`,
    `Sizes: ${draft.sizes.join(", ") || "—"}`,
    `Photos: ${draft.photos.length}`,
    `Total stock: ${svc.draftTotalStock(draft)}`,
    "",
    "Stock by colour:",
    stockLine(draft),
  ].join("\n")
}

function normalizeStock(draft: TelegramDraft): Record<string, Record<string, number>> {
  const next: Record<string, Record<string, number>> = {}
  for (const color of draft.colors) {
    next[color] = {}
    for (const size of draft.sizes) {
      next[color][size] = draft.stock[color]?.[size] ?? 0
    }
  }
  return next
}

async function sendCategories(chatId: number, prefix: "cat" | "upd:cat") {
  const categories = await svc.listCategories()
  const rows = categories.map((category) => [{ text: category.name, data: `${prefix}:${category.id}` }])
  rows.push([{ text: "Cancel", data: "flow:cancel" }])
  await reply(chatId, "Choose a category.", kb.inline(rows))
}

async function sendPreview(chatId: number, draft: TelegramDraft) {
  await reply(chatId, previewText(draft), kb.previewKeyboard())
}

async function askStock(chatId: number, draft: TelegramDraft) {
  const index = draft.stockColorIndex ?? 0
  const color = draft.colors[index]
  if (!color) {
    await sendPreview(chatId, draft)
    return
  }
  await reply(
    chatId,
    [
      `📦 Stock for ${color} (${index + 1}/${draft.colors.length})`,
      "",
      `Send quantities for each size. Example: ${draft.sizes.map((size, i) => `${size}=${i === 0 ? 10 : 0}`).join(", ")}`,
      "You can also send “all 0”.",
      "",
      "Reply /cancel to stop.",
    ].join("\n"),
  )
}

export async function handleTelegramUpdate(update: TelegramUpdate): Promise<void> {
  if (!(await claimUpdate(update.update_id))) {
    logger.debug("telegram.duplicate_update", { updateId: update.update_id })
    return
  }

  try {
    await processTelegramUpdate(update)
  } catch (error) {
    // Release the claim so Telegram's retry can make another attempt after a
    // transient failure (database blip, network error sending a reply, …).
    await db.telegramUpdate.delete({ where: { updateId: BigInt(update.update_id) } }).catch(() => {})
    logger.error("telegram.update_failed", {
      updateId: update.update_id,
      error: error instanceof Error ? error.message : String(error),
    })
    throw error
  }
}

async function processTelegramUpdate(update: TelegramUpdate): Promise<void> {
  const message = update.message ?? update.edited_message
  const callback = update.callback_query
  const from = callback?.from ?? message?.from
  const chatId = callback?.message?.chat.id ?? message?.chat.id

  if (!from || !chatId) return

  if (!ownerAllowlistConfigured()) {
    logger.warn("telegram.owner_not_configured", {
      chatId,
      userId: from.id,
      username: from.username ?? null,
    })
    await reply(
      chatId,
      [
        "⚙️ This bot is not configured yet.",
        "",
        `Your Telegram chat id is: ${chatId}`,
        "Add it to TELEGRAM_OWNER_CHAT_IDS in the server environment, then restart the app.",
      ].join("\n"),
    )
    return
  }

  if (!isOwnerChat(chatId)) {
    await reply(chatId, "⛔ You are not authorised to manage this shop.")
    logger.warn("telegram.unauthorized", { chatId, userId: from.id })
    await svc.logActivity({
      actorType: "telegram",
      actorId: String(from.id),
      action: "telegram.unauthorized",
      entityType: "telegram",
      meta: { chatId, username: from.username ?? null, result: "rejected" },
    })
    return
  }

  const limited = await rateLimit("telegram", String(from.id), 45, 60)
  if (!limited.allowed) {
    await reply(chatId, "⏳ Too many actions. Please wait a moment and try again.")
    return
  }

  if (callback) {
    await tg.answerCallbackQuery(callback.id)
    await handleCallback(callback, String(from.id), chatId)
    return
  }

  if (message) {
    await handleMessage(message, String(from.id), chatId)
  }
}

async function handleMessage(message: TelegramMessage, userId: string, chatId: number) {
  const session = await getSession(userId)
  const step = session?.step ?? "idle"
  const text = (message.text ?? "").trim()

  if (message.photo?.length) {
    await handlePhoto(message, userId, chatId, step)
    return
  }

  if (!text) {
    await reply(chatId, "Send a text message, or /cancel to stop.")
    return
  }

  if (text.startsWith("/")) {
    const command = text.slice(1).split(/[\s@]/)[0]?.toLowerCase() ?? ""
    switch (command) {
      case "start":
        await clearSession(userId)
        await reply(chatId, welcomeText(), mainMenu())
        return
      case "help":
        await reply(chatId, helpText(), mainMenu())
        return
      case "cancel":
        await cancelFlow(userId, chatId)
        return
      case "addproduct":
        await startAdd(userId, chatId)
        return
      case "updateproduct":
        await startSearch(userId, chatId, "upd:search", "✏️ Update product\n\nSend the product name or SKU to search.")
        return
      case "stock":
        await startSearch(userId, chatId, "stock:search", "📦 Update stock\n\nSend the product name or SKU to search.")
        return
      case "findproduct":
        await startSearch(userId, chatId, "find:query", "🔎 Find product\n\nSend a name or SKU to search.")
        return
      case "unpublish":
        await startSearch(userId, chatId, "unp:search", "🚫 Unpublish product\n\nSend the product name or SKU to search.")
        return
      default:
        await reply(chatId, "Unknown command. Send /help to see what I can do.")
        return
    }
  }

  if (text === kb.MENU.add) return startAdd(userId, chatId)
  if (text === kb.MENU.update) return startSearch(userId, chatId, "upd:search", "✏️ Update product\n\nSend the product name or SKU to search.")
  if (text === kb.MENU.stock) return startSearch(userId, chatId, "stock:search", "📦 Update stock\n\nSend the product name or SKU to search.")
  if (text === kb.MENU.find) return startSearch(userId, chatId, "find:query", "🔎 Find product\n\nSend a name or SKU to search.")
  if (text === kb.MENU.unpublish) return startSearch(userId, chatId, "unp:search", "🚫 Unpublish product\n\nSend the product name or SKU to search.")
  if (text === kb.MENU.help) return reply(chatId, helpText(), mainMenu())

  await handleTextStep(text, userId, chatId, step, session?.sessionData ? draftFromSession(session) : await loadDraft(userId))
}

async function startAdd(userId: string, chatId: number) {
  await saveSession({
    telegramUserId: userId,
    chatId: String(chatId),
    step: "add:photos",
    draft: emptyDraft(),
  })
  await reply(
    chatId,
    [
      "🆕 Add product — step 1 of 9: photos",
      "",
      `Send up to ${MAX_PHOTOS} product photos one at a time.`,
      "When you have finished, tap “Photos done”.",
    ].join("\n"),
    kb.photosKeyboard(),
  )
}

async function startSearch(userId: string, chatId: number, step: string, prompt: string) {
  await saveSession({ telegramUserId: userId, chatId: String(chatId), step, draft: emptyDraft() })
  await reply(chatId, prompt)
}

async function cancelFlow(userId: string, chatId: number) {
  const draft = await loadDraft(userId)
  await clearSession(userId)
  if (draft.photos.length) {
    await Promise.all(draft.photos.map((photo) => deleteUploadedImage(photo)))
  }
  await reply(chatId, "Cancelled. Nothing was saved.", mainMenu())
}

async function handlePhoto(message: TelegramMessage, userId: string, chatId: number, step: string) {
  if (!PHOTO_STEPS.has(step)) {
    await reply(chatId, "I don't need a photo right now. Send /help to see the available actions.")
    return
  }

  const draft = await loadDraft(userId)
  if (draft.photos.length >= MAX_PHOTOS) {
    await reply(chatId, `You already have ${MAX_PHOTOS} photos. Tap “Photos done” to continue.`)
    return
  }

  const best = [...(message.photo ?? [])].sort((a, b) => (b.file_size ?? 0) - (a.file_size ?? 0))[0]
  if (!best) {
    await reply(chatId, "I could not read that photo. Please send it again.")
    return
  }

  await tg.sendChatAction(chatId, "upload_photo")
  try {
    const file = await tg.getFile(best.file_id)
    if (!file.file_path) throw new ImageUploadError("Telegram did not return a download path.")
    const buffer = await tg.downloadTelegramFile(file.file_path)
    const uploaded = await uploadProductImage(buffer, "image/jpeg")
    const photos = [...draft.photos, uploaded]
    await saveSession({
      telegramUserId: userId,
      chatId: String(chatId),
      step,
      draft: { ...draft, photos },
    })
    await reply(
      chatId,
      `✅ Photo ${photos.length} added. Send another, or tap “Photos done”.`,
      step === "upd:photos" ? kb.updatePhotosKeyboard() : kb.photosKeyboard(),
    )
  } catch (error) {
    const text = error instanceof ImageUploadError ? error.message : "The photo could not be uploaded. Please try again."
    logger.warn("telegram.photo_failed", {
      userId,
      error: error instanceof Error ? error.message : String(error),
    })
    await svc.logActivity({
      actorType: "telegram",
      actorId: userId,
      action: "telegram.image_upload_failed",
      entityType: "product",
      meta: { error: error instanceof Error ? error.message : String(error), result: "failed" },
    })
    await reply(chatId, `⚠️ ${text}`)
  }
}

async function handleTextStep(
  text: string,
  userId: string,
  chatId: number,
  step: string,
  draft: TelegramDraft,
) {
  switch (step) {
    case "add:name":
    case "add:edit:name": {
      if (text.length < 2 || text.length > 120) {
        await reply(chatId, "Send a product name between 2 and 120 characters.")
        return
      }
      const next = { ...draft, name: text }
      if (step === "add:edit:name") {
        await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:preview", draft: next })
        await sendPreview(chatId, next)
        return
      }
      await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:category", draft: next })
      await sendCategories(chatId, "cat")
      return
    }

    case "add:description":
    case "add:edit:description": {
      if (text.length < 10 || text.length > 2000) {
        await reply(chatId, "Send a description between 10 and 2000 characters.")
        return
      }
      const next = { ...draft, description: text }
      if (step === "add:edit:description") {
        await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:preview", draft: next })
        await sendPreview(chatId, next)
        return
      }
      await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:price", draft: next })
      await reply(chatId, "Step 5 of 9: selling price in INR.\nExample: 1499")
      return
    }

    case "add:price":
    case "add:edit:price": {
      const value = svc.parseInr(text)
      if (value == null) {
        await reply(chatId, "Send a selling price in INR, for example 1499 or 1499.00.")
        return
      }
      const next = { ...draft, sellingPriceInr: value }
      if (step === "add:edit:price") {
        await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:preview", draft: next })
        await sendPreview(chatId, next)
        return
      }
      await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:original", draft: next })
      await reply(chatId, "Step 6 of 9: original / MRP price in INR.\nSend “skip” if there is no discount.")
      return
    }

    case "add:original":
    case "add:edit:original": {
      let value: number | null = null
      if (!/^(skip|no|none|-)$/i.test(text)) {
        value = svc.parseInr(text)
        if (value == null) {
          await reply(chatId, "Send the original price in INR, or send “skip”.")
          return
        }
      }
      const next = { ...draft, originalPriceInr: value }
      if (step === "add:edit:original") {
        await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:preview", draft: next })
        await sendPreview(chatId, next)
        return
      }
      await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:colors", draft: next })
      await reply(chatId, "Step 7 of 9: colours.\nSend one or more, separated by commas. Example: Black, White, Navy")
      return
    }

    case "add:colors":
    case "add:edit:colors": {
      const colors = svc.parseColorList(text)
      if (!colors.length) {
        await reply(chatId, "Send at least one colour name, separated by commas.")
        return
      }
      const next = { ...draft, colors, stock: normalizeStock({ ...draft, colors }) }
      if (step === "add:edit:colors") {
        await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:preview", draft: next })
        await sendPreview(chatId, next)
        return
      }
      await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:sizes", draft: next })
      await reply(chatId, "Step 8 of 9: sizes.\nSend one or more, separated by commas. Example: S, M, L, XL")
      return
    }

    case "add:sizes":
    case "add:edit:sizes": {
      const sizes = svc.parseSizeList(text)
      if (!sizes.length) {
        await reply(chatId, "Send at least one size, separated by commas.")
        return
      }
      const base = { ...draft, sizes }
      const next = { ...base, stock: normalizeStock(base), stockColorIndex: 0 }
      if (step === "add:edit:sizes") {
        await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:preview", draft: next })
        await sendPreview(chatId, next)
        return
      }
      await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:stock", draft: next })
      await askStock(chatId, next)
      return
    }

    case "add:edit:stock": {
      const next = { ...draft, stock: normalizeStock(draft), stockColorIndex: 0 }
      await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:stock", draft: next })
      await askStock(chatId, next)
      return
    }

    case "add:stock": {
      const result = svc.parseStockInput(text, draft.sizes)
      if ("error" in result) {
        await reply(chatId, `⚠️ ${result.error}`)
        return
      }
      const color = draft.colors[draft.stockColorIndex ?? 0]
      if (!color) {
        await reply(chatId, "That stock step expired. Send /cancel and start again.")
        return
      }
      const stock = { ...draft.stock, [color]: result }
      const nextIndex = (draft.stockColorIndex ?? 0) + 1
      if (nextIndex < draft.colors.length) {
        const next = { ...draft, stock, stockColorIndex: nextIndex }
        await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:stock", draft: next })
        await askStock(chatId, next)
        return
      }
      const next = { ...draft, stock, stockColorIndex: 0 }
      await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:preview", draft: next })
      await sendPreview(chatId, next)
      return
    }

    case "upd:search":
    case "stock:search":
    case "find:query":
    case "unp:search": {
      await runSearch(text, userId, chatId, step, draft)
      return
    }

    case "upd:edit:name":
    case "upd:edit:description":
    case "upd:edit:price":
    case "upd:edit:original": {
      await applyUpdateField(text, userId, chatId, step, draft)
      return
    }

    case "stock:value": {
      const quantity = Number.parseInt(text, 10)
      if (!/^\d+$/.test(text.trim()) || !Number.isSafeInteger(quantity)) {
        await reply(chatId, "Send a whole number of 0 or more.")
        return
      }
      if (!draft.stockTarget) {
        await reply(chatId, "That stock selection expired. Send /stock to start again.")
        return
      }
      try {
        await svc.setStock(draft.stockTarget, quantity, userId)
        await clearSession(userId)
        await reply(
          chatId,
          `✅ Stock updated: ${draft.stockTarget.label} is now ${quantity}.`,
          kb.inline([[{ text: "📦 Update another", data: "menu:stock" }], [{ text: "Main menu", data: "menu:main" }]]),
        )
      } catch (error) {
        await reply(chatId, `⚠️ ${error instanceof Error ? error.message : "Stock could not be updated."}`)
      }
      return
    }

    case "upd:edit:category":
      await reply(chatId, "Use the category buttons above, or send /cancel.")
      return

    default:
      await reply(chatId, "Send /start to see the menu, or /cancel to stop the current flow.")
  }
}

async function handleCallback(callback: TelegramCallbackQuery, userId: string, chatId: number) {
  const data = callback.data ?? ""
  if (!data) return

  if (data === "flow:cancel") {
    await cancelFlow(userId, chatId)
    return
  }

  if (data === "menu:main") {
    await clearSession(userId)
    await reply(chatId, welcomeText(), mainMenu())
    return
  }

  if (data === "menu:stock") {
    await startSearch(userId, chatId, "stock:search", "📦 Update stock\n\nSend the product name or SKU to search.")
    return
  }

  if (data === "menu:add") {
    await startAdd(userId, chatId)
    return
  }

  if (data.startsWith("cat:") || data.startsWith("sub:")) {
    await handleAddCallback(data, userId, chatId)
    return
  }

  if (data.startsWith("add:")) {
    await handleAddCallback(data, userId, chatId)
    return
  }

  if (data.startsWith("upd:")) {
    await handleUpdateCallback(data, userId, chatId)
    return
  }

  if (data.startsWith("stock:")) {
    await handleStockCallback(data, userId, chatId)
    return
  }

  if (data.startsWith("find:")) {
    await handleFindCallback(data, userId, chatId)
    return
  }

  if (data.startsWith("unp:")) {
    await handleUnpublishCallback(data, userId, chatId)
    return
  }

  await reply(chatId, "That button has expired. Send /start to begin again.", mainMenu())
}

async function handleAddCallback(data: string, userId: string, chatId: number) {
  const draft = await loadDraft(userId)

  if (data === "add:photos_done") {
    if (!draft.photos.length) {
      await reply(chatId, "Add at least one photo before continuing.")
      return
    }
    if (draft.returnToPreview) {
      const next = { ...draft, returnToPreview: false }
      await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:preview", draft: next })
      await sendPreview(chatId, next)
      return
    }
    await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:name", draft: { ...draft, returnToPreview: false } })
    await reply(chatId, "Step 2 of 9: product name.")
    return
  }

  if (data === "add:preview") {
    await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:preview", draft })
    await sendPreview(chatId, draft)
    return
  }

  if (data === "add:edit_menu") {
    await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:preview", draft })
    await reply(chatId, "What would you like to edit?", kb.editMenuKeyboard())
    return
  }

  if (data === "add:save_draft" || data === "add:publish") {
    await finalizeAdd(userId, chatId, data === "add:publish" ? "active" : "draft")
    return
  }

  if (data.startsWith("add:edit:")) {
    const field = data.slice("add:edit:".length)
    switch (field) {
      case "name":
        await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:edit:name", draft })
        await reply(chatId, `Current name: ${draft.name ?? "—"}\nSend the new name.`)
        return
      case "description":
        await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:edit:description", draft })
        await reply(chatId, "Send the new description.")
        return
      case "price":
        await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:edit:price", draft })
        await reply(chatId, "Send the new selling price in INR.")
        return
      case "original":
        await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:edit:original", draft })
        await reply(chatId, "Send the new original price in INR, or “skip”.")
        return
      case "category":
        await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:category", draft })
        await sendCategories(chatId, "cat")
        return
      case "colors":
        await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:edit:colors", draft })
        await reply(chatId, `Current colours: ${draft.colors.join(", ") || "—"}\nSend the new colours, separated by commas.`)
        return
      case "sizes":
        await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:edit:sizes", draft })
        await reply(chatId, `Current sizes: ${draft.sizes.join(", ") || "—"}\nSend the new sizes, separated by commas.`)
        return
      case "stock":
        await handleTextStep("", userId, chatId, "add:edit:stock", draft)
        return
      case "photos":
        await saveSession({
          telegramUserId: userId,
          chatId: String(chatId),
          step: "add:photos",
          draft: { ...draft, returnToPreview: true },
        })
        await reply(chatId, `Send more photos (up to ${MAX_PHOTOS} total), then tap “Photos done”.`, kb.photosKeyboard())
        return
      default:
        await reply(chatId, "Unknown edit option.")
    }
    return
  }

  if (data.startsWith("cat:")) {
    if (data === "cat:skip") {
      await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:description", draft })
      await reply(chatId, "Step 4 of 9: description.")
      return
    }
    const categoryId = data.slice("cat:".length)
    const category = await svc.getCategory(categoryId)
    if (!category) {
      await reply(chatId, "That category no longer exists. Choose another.")
      await sendCategories(chatId, "cat")
      return
    }
    if (category.subcategories.length) {
      const next = { ...draft, categoryId: category.id, categoryName: category.name, subcategory: null }
      await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:subcategory", draft: next })
      await reply(chatId, "Step 3 of 9: subcategory.", subcategoryRows(category.subcategories))
      return
    }
    const next = { ...draft, categoryId: category.id, categoryName: category.name, subcategory: null }
    await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:description", draft: next })
    await reply(chatId, "Step 4 of 9: description.")
    return
  }

  if (data.startsWith("sub:")) {
    if (data === "sub:skip") {
      const next = { ...draft, subcategory: null }
      await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:description", draft: next })
      await reply(chatId, "Step 4 of 9: description.")
      return
    }
    if (!draft.categoryId) {
      await reply(chatId, "Choose a category first. Send /cancel and start again.")
      return
    }
    const category = await svc.getCategory(draft.categoryId)
    const index = Number.parseInt(data.slice("sub:".length), 10)
    const subcategory = category?.subcategories[index]
    if (!subcategory) {
      await reply(chatId, "That subcategory is no longer available. Choose another.")
      return
    }
    const next = { ...draft, subcategory }
    await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "add:description", draft: next })
    await reply(chatId, "Step 4 of 9: description.")
    return
  }
}

function subcategoryRows(subcategories: string[]) {
  const values = subcategories.slice(0, 10)
  const rows: Array<Array<{ text: string; data: string }>> = []
  for (let index = 0; index < values.length; index += 2) {
    rows.push(
      values.slice(index, index + 2).map((value, offset) => ({
        text: value,
        data: `sub:${index + offset}`,
      })),
    )
  }
  rows.push([{ text: "Skip", data: "sub:skip" }])
  rows.push([{ text: "Cancel", data: "flow:cancel" }])
  return kb.inline(rows)
}

async function finalizeAdd(userId: string, chatId: number, status: "draft" | "active") {
  const draft = await loadDraft(userId)
  await tg.sendChatAction(chatId, "typing")
  try {
    const product = await svc.createProductFromDraft(draft, userId, status)
    await clearSession(userId)
    const url = await svc.productUrl(product.slug)
    await reply(
      chatId,
      [
        status === "active" ? "🚀 Product published" : "💾 Product saved as draft",
        "",
        product.name,
        `SKU: ${product.sku}`,
        status === "active"
          ? "It is now visible on the storefront and in the admin dashboard."
          : "It is visible in the admin dashboard. Publish it from there or update its status.",
      ].join("\n"),
      kb.inline([
        [{ text: "View product", url }],
        [{ text: "➕ Add another", data: "menu:add" }, { text: "Main menu", data: "menu:main" }],
      ]),
    )
  } catch (error) {
    logger.error("telegram.product_create_failed", {
      userId,
      error: error instanceof Error ? error.message : String(error),
    })
    if (error instanceof svc.ProductServiceError) {
      await reply(chatId, `⚠️ ${error.message}`, kb.inline([[{ text: "← Back to preview", data: "add:preview" }]]))
      return
    }
    // Unexpected failure (e.g. database): remove orphaned uploads so they do not
    // accumulate, and ask for fresh photos.
    await Promise.all(draft.photos.map((photo) => deleteUploadedImage(photo)))
    await saveSession({
      telegramUserId: userId,
      chatId: String(chatId),
      step: "add:photos",
      draft: { ...draft, photos: [] },
    })
    await reply(chatId, "⚠️ The product could not be saved. Your uploaded photos were removed. Please resend them.", kb.photosKeyboard())
  }
}

async function runSearch(
  query: string,
  userId: string,
  chatId: number,
  step: string,
  draft: TelegramDraft,
) {
  if (query.trim().length < 2) {
    await reply(chatId, "Send at least two characters to search.")
    return
  }
  const results = await svc.searchProducts(query)
  if (!results.length) {
    await reply(chatId, `No products found for “${query}”. Try another name or SKU.`)
    return
  }

  if (step === "find:query") {
    const lines = results.map((product, index) => {
      const price = svc.formatProductPrice(product)
      return `${index + 1}. ${product.name}\n   SKU ${product.sku} · ${product.status} · stock ${product.stock} · ${price}`
    })
    const rows = results.map((product) => [
      { text: `Open ${truncate(product.name, 28)}`, url: `${env.NEXT_PUBLIC_APP_URL}/products/${product.slug}` },
    ])
    await clearSession(userId)
    await reply(chatId, [`🔎 Results for “${query}”`, "", ...lines].join("\n").slice(0, 4096), kb.inline(rows))
    return
  }

  const prefix = step === "upd:search" ? "upd:pick" : step === "stock:search" ? "stock:pick" : "unp:pick"
  const rows = results.map((product) => [
    { text: `${truncate(product.name, 30)} · ${product.sku}`, data: `${prefix}:${product.id}` },
  ])
  rows.push([{ text: "Cancel", data: "flow:cancel" }])
  await saveSession({ telegramUserId: userId, chatId: String(chatId), step: `${prefix.replace(":pick", "")}:pick`, draft })
  await reply(chatId, "Choose a product.", kb.inline(rows))
}

async function handleUpdateCallback(data: string, userId: string, chatId: number) {
  const draft = await loadDraft(userId)

  if (data.startsWith("upd:pick:")) {
    const product = await svc.getProductForTelegram(data.slice("upd:pick:".length))
    if (!product) {
      await reply(chatId, "That product no longer exists.")
      return
    }
    const next: TelegramDraft = { ...emptyDraft(), productId: product.id, pendingUpdate: {} }
    await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "upd:menu", draft: next })
    await sendUpdateMenu(chatId, next, product)
    return
  }

  if (!draft.productId) {
    await reply(chatId, "No product selected. Send /updateproduct to start again.")
    return
  }

  if (data === "upd:menu") {
    const product = await svc.getProductForTelegram(draft.productId)
    if (!product) {
      await clearSession(userId)
      await reply(chatId, "That product no longer exists.", mainMenu())
      return
    }
    await sendUpdateMenu(chatId, draft, product)
    return
  }

  if (data === "upd:photos") {
    await saveSession({
      telegramUserId: userId,
      chatId: String(chatId),
      step: "upd:photos",
      draft: { ...draft, photos: [] },
    })
    await reply(chatId, `Send up to ${MAX_PHOTOS} new photos, then tap “Photos done”.`, kb.updatePhotosKeyboard())
    return
  }

  if (data === "upd:photos_done") {
    const pending = draft.pendingUpdate ?? {}
    const next: TelegramDraft = {
      ...draft,
      photos: [],
      pendingUpdate: { ...pending, newImages: [...(pending.newImages ?? []), ...draft.photos] },
    }
    await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "upd:menu", draft: next })
    const product = await svc.getProductForTelegram(next.productId!)
    if (product) await sendUpdateMenu(chatId, next, product)
    return
  }

  if (data === "upd:photos_clear") {
    const pending = draft.pendingUpdate ?? {}
    const next: TelegramDraft = {
      ...draft,
      photos: [],
      pendingUpdate: { ...pending, removeImages: true },
    }
    await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "upd:photos", draft: next })
    await reply(
      chatId,
      "Existing photos will be replaced. Send at least one new photo, then tap “Photos done”.",
      kb.updatePhotosKeyboard(),
    )
    return
  }

  if (data.startsWith("upd:field:")) {
    const field = data.slice("upd:field:".length)
    if (field === "category") {
      await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "upd:edit:category", draft })
      await sendCategories(chatId, "upd:cat")
      return
    }
    if (field === "status") {
      await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "upd:status", draft })
      await reply(chatId, "Choose the new status.\n\nDraft and archived products are hidden from the storefront.", kb.statusKeyboard())
      return
    }
    const prompts: Record<string, string> = {
      name: "Send the new product name.",
      description: "Send the new description.",
      price: "Send the new selling price in INR.",
      original: "Send the new original price in INR, or “skip” to remove it.",
    }
    const prompt = prompts[field]
    if (!prompt) {
      await reply(chatId, "Unknown field.")
      return
    }
    await saveSession({ telegramUserId: userId, chatId: String(chatId), step: `upd:edit:${field}`, draft })
    await reply(chatId, prompt)
    return
  }

  if (data.startsWith("upd:cat:")) {
    const category = await svc.getCategory(data.slice("upd:cat:".length))
    if (!category) {
      await reply(chatId, "That category no longer exists.")
      return
    }
    const next: TelegramDraft = {
      ...draft,
      pendingUpdate: { ...(draft.pendingUpdate ?? {}), categoryId: category.id },
    }
    await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "upd:menu", draft: next })
    await reply(chatId, `✅ Category set to ${category.name}.`)
    const product = await svc.getProductForTelegram(next.productId!)
    if (product) await sendUpdateMenu(chatId, next, product)
    return
  }

  if (data.startsWith("upd:status:")) {
    const status = data.slice("upd:status:".length)
    if (!["draft", "active", "archived"].includes(status)) {
      await reply(chatId, "Invalid status.")
      return
    }
    const next: TelegramDraft = {
      ...draft,
      pendingUpdate: { ...(draft.pendingUpdate ?? {}), status },
    }
    await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "upd:menu", draft: next })
    const product = await svc.getProductForTelegram(next.productId!)
    if (product) await sendUpdateMenu(chatId, next, product)
    return
  }

  if (data === "upd:save") {
    await saveUpdate(userId, chatId, draft)
    return
  }

  if (data === "upd:confirm") {
    await saveUpdate(userId, chatId, draft)
  }
}

async function sendUpdateMenu(
  chatId: number,
  draft: TelegramDraft,
  product: NonNullable<Awaited<ReturnType<typeof svc.getProductForTelegram>>>,
) {
  const pending = draft.pendingUpdate ?? {}
  const pendingLines: string[] = []
  if (pending.name !== undefined) pendingLines.push(`Name → ${pending.name}`)
  if (pending.description !== undefined) pendingLines.push("Description updated")
  if (pending.sellingPriceInr !== undefined) pendingLines.push(`Selling price → ₹${pending.sellingPriceInr}`)
  if (pending.originalPriceInr !== undefined) pendingLines.push(`Original price → ${pending.originalPriceInr == null ? "removed" : `₹${pending.originalPriceInr}`}`)
  if (pending.categoryId !== undefined) pendingLines.push("Category changed")
  if (pending.status !== undefined) pendingLines.push(`Status → ${pending.status}`)
  if (pending.newImages?.length) pendingLines.push(`${pending.newImages.length} new photo(s)`)
  if (pending.removeImages) pendingLines.push("Existing photos will be replaced")

  const price = svc.formatProductPrice(product)
  const colourVariants = product.variants.filter((variant) => variant.type === "color")
  const sizeVariants = product.variants.filter((variant) => variant.type === "size")

  await reply(
    chatId,
    [
      "✏️ Update product",
      "",
      `${product.name} · ${product.sku}`,
      `Status: ${product.status}`,
      `Category: ${product.category.name}`,
      `Price: ${price}`,
      `Total stock: ${product.stock}`,
      `Colours: ${colourVariants.map((variant) => variant.name).join(", ") || "—"}`,
      `Sizes: ${sizeVariants.map((variant) => variant.name).join(", ") || "—"}`,
      `Photos: ${product.productImages.length || 1}`,
      "",
      pendingLines.length ? `Pending changes:\n• ${pendingLines.join("\n• ")}` : "No pending changes yet.",
      "",
      "Choose a field to edit, then tap “Save changes”.",
    ].join("\n").slice(0, 4096),
    kb.updateMenuKeyboard(),
  )
}

async function applyUpdateField(
  text: string,
  userId: string,
  chatId: number,
  step: string,
  draft: TelegramDraft,
) {
  const pending = { ...(draft.pendingUpdate ?? {}) }
  const field = step.slice("upd:edit:".length)

  if (field === "name") {
    if (text.length < 2 || text.length > 120) {
      await reply(chatId, "Send a product name between 2 and 120 characters.")
      return
    }
    pending.name = text
  } else if (field === "description") {
    if (text.length < 10 || text.length > 2000) {
      await reply(chatId, "Send a description between 10 and 2000 characters.")
      return
    }
    pending.description = text
  } else if (field === "price") {
    const value = svc.parseInr(text)
    if (value == null) {
      await reply(chatId, "Send a selling price in INR, for example 1499.")
      return
    }
    pending.sellingPriceInr = value
  } else if (field === "original") {
    if (/^(skip|no|none|-)$/i.test(text)) {
      pending.originalPriceInr = null
    } else {
      const value = svc.parseInr(text)
      if (value == null) {
        await reply(chatId, "Send the original price in INR, or send “skip”.")
        return
      }
      pending.originalPriceInr = value
    }
  }

  const next: TelegramDraft = { ...draft, pendingUpdate: pending }
  await saveSession({ telegramUserId: userId, chatId: String(chatId), step: "upd:menu", draft: next })
  const product = await svc.getProductForTelegram(next.productId!)
  if (product) await sendUpdateMenu(chatId, next, product)
}

async function saveUpdate(userId: string, chatId: number, draft: TelegramDraft) {
  if (!draft.productId) {
    await reply(chatId, "No product selected. Send /updateproduct to start again.")
    return
  }
  const pending = draft.pendingUpdate ?? {}
  if (!Object.keys(pending).length && !draft.photos.length) {
    await reply(chatId, "There are no changes to save.")
    return
  }
  if (draft.photos.length) {
    pending.newImages = [...(pending.newImages ?? []), ...draft.photos]
  }
  await tg.sendChatAction(chatId, "typing")
  try {
    const updated = await svc.applyProductUpdate(draft.productId, pending, userId)
    await clearSession(userId)
    const url = await svc.productUrl(updated.slug)
    await reply(
      chatId,
      [`✅ Saved changes to ${updated.name}.`, `SKU: ${updated.sku}`, `Status: ${updated.status}`].join("\n"),
      kb.inline([[{ text: "View product", url }], [{ text: "Main menu", data: "menu:main" }]]),
    )
  } catch (error) {
    logger.error("telegram.product_update_failed", {
      userId,
      productId: draft.productId,
      error: error instanceof Error ? error.message : String(error),
    })
    await reply(chatId, `⚠️ ${error instanceof Error ? error.message : "The product could not be updated."}`)
  }
}

async function handleStockCallback(data: string, userId: string, chatId: number) {
  const draft = await loadDraft(userId)

  if (data.startsWith("stock:pick:")) {
    const product = await svc.getProductForTelegram(data.slice("stock:pick:".length))
    if (!product) {
      await reply(chatId, "That product no longer exists.")
      return
    }
    const targets = await svc.listStockTargets(product.id)
    if (!targets.length) {
      await reply(chatId, "This product has no variations to update.")
      return
    }
    const rows = targets.map((target) => [
      {
        text: `${truncate(target.label, 34)} · ${target.current}`,
        data: `stock:t:${target.type}:${target.id}`,
      },
    ])
    rows.push([{ text: "Cancel", data: "flow:cancel" }])
    await saveSession({
      telegramUserId: userId,
      chatId: String(chatId),
      step: "stock:target",
      draft: { ...draft, stockProductId: product.id },
    })
    await reply(chatId, `📦 ${product.name}\nChoose the variation to update.`, kb.inline(rows))
    return
  }

  if (data.startsWith("stock:t:")) {
    const [, , type, id] = data.split(":")
    if (!draft.stockProductId || !id || !type) {
      await reply(chatId, "That stock selection expired. Send /stock to start again.")
      return
    }
    const targets = await svc.listStockTargets(draft.stockProductId)
    const target = targets.find((entry) => entry.type === type && entry.id === id)
    if (!target) {
      await reply(chatId, "That variation no longer exists.")
      return
    }
    await saveSession({
      telegramUserId: userId,
      chatId: String(chatId),
      step: "stock:value",
      draft: { ...draft, stockTarget: target },
    })
    await reply(chatId, `${target.label}\nCurrent stock: ${target.current}\n\nSend the new quantity (0 or more).`)
    return
  }
}

async function handleFindCallback(data: string, userId: string, chatId: number) {
  if (data === "find:again") {
    await startSearch(userId, chatId, "find:query", "🔎 Find product\n\nSend a name or SKU to search.")
    return
  }
}

async function handleUnpublishCallback(data: string, userId: string, chatId: number) {
  if (data.startsWith("unp:pick:")) {
    const product = await svc.getProductForTelegram(data.slice("unp:pick:".length))
    if (!product) {
      await reply(chatId, "That product no longer exists.")
      return
    }
    await reply(
      chatId,
      [
        "🚫 Unpublish product",
        "",
        `${product.name} · ${product.sku}`,
        `Current status: ${product.status}`,
        "",
        "This hides it from the storefront. It stays in the admin dashboard and can be republished later.",
      ].join("\n"),
      kb.inline([
        [
          { text: "🚫 Unpublish", data: `unp:c:${product.id}` },
          { text: "Cancel", data: "flow:cancel" },
        ],
      ]),
    )
    return
  }

  if (data.startsWith("unp:c:")) {
    const productId = data.slice("unp:c:".length)
    try {
      const updated = await svc.unpublishProduct(productId, userId)
      await clearSession(userId)
      await reply(
        chatId,
        `✅ ${updated.name} is now archived and hidden from the storefront.`,
        kb.inline([[{ text: "Main menu", data: "menu:main" }]]),
      )
    } catch (error) {
      await reply(chatId, `⚠️ ${error instanceof Error ? error.message : "The product could not be unpublished."}`)
    }
  }
}

// Housekeeping: drop stale update ledger rows and expired sessions. Called from
// the webhook route; errors are non-fatal.
export async function runTelegramHousekeeping() {
  await sweepExpiredTelegramSessions()
  const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
  await db.telegramUpdate.deleteMany({ where: { receivedAt: { lt: cutoff } } }).catch(() => {})
}
