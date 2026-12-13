import "server-only"

import { randomUUID } from "node:crypto"
import type { Prisma } from "@prisma/client"
import { revalidatePath } from "next/cache"

import { db } from "@/lib/db"
import { logger } from "@/lib/logger"
import { formatInr, inrCentsToUsdCents, usdCentsToInrCents } from "@/lib/money"
import type { TelegramDraft, UploadedImage } from "@/lib/telegram/state"

export class ProductServiceError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "ProductServiceError"
  }
}

export interface CategoryOption {
  id: string
  name: string
  slug: string
  subcategories: string[]
}

export interface ProductSearchResult {
  id: string
  name: string
  sku: string
  status: string
  priceCents: number
  salePriceCents: number | null
  stock: number
  slug: string
  image: string
  categoryName: string
}

const COLOR_HEX: Record<string, string> = {
  black: "#111827",
  white: "#f8fafc",
  offwhite: "#f1f5f9",
  ivory: "#fffff0",
  cream: "#f5f0e1",
  beige: "#d6c7a1",
  brown: "#7c4a1e",
  tan: "#c19a6b",
  camel: "#c19a6b",
  grey: "#808080",
  gray: "#6b7280",
  charcoal: "#374151",
  silver: "#c0c0c0",
  red: "#dc2626",
  maroon: "#7f1d1d",
  burgundy: "#800020",
  pink: "#ec4899",
  blush: "#f4c2c2",
  rose: "#e11d48",
  orange: "#f97316",
  rust: "#b7410e",
  saffron: "#f4c430",
  yellow: "#eab308",
  gold: "#d4af37",
  green: "#16a34a",
  olive: "#556b2f",
  sage: "#9caf88",
  mint: "#98ff98",
  teal: "#0d9488",
  turquoise: "#40e0d0",
  blue: "#2563eb",
  navy: "#1e3a8a",
  indigo: "#4b0082",
  sky: "#7dd3fc",
  denim: "#1560bd",
  purple: "#7e22ce",
  violet: "#8b5cf6",
  lavender: "#b57edc",
  magenta: "#d946ef",
  multicolor: "#f59e0b",
}

function hashHex(value: string): number {
  let hash = 0
  for (let index = 0; index < value.length; index++) hash = (hash * 31 + value.charCodeAt(index)) >>> 0
  return hash
}

/** Deterministic, unique swatch colour per colour name. */
export function colorHexes(names: string[]): Record<string, string> {
  const used = new Set<string>()
  const result: Record<string, string> = {}
  for (const name of names) {
    const key = name.toLowerCase().replace(/[^a-z0-9]/g, "")
    let hex = COLOR_HEX[key]
    if (!hex) {
      const value = hashHex(name)
      hex = `#${(value % 0xffffff).toString(16).padStart(6, "0")}`
    }
    let guard = 0
    while (used.has(hex.toLowerCase()) && guard < 100) {
      const value = Number.parseInt(hex.slice(1), 16)
      hex = `#${((value + 0x111111) % 0xffffff).toString(16).padStart(6, "0")}`
      guard++
    }
    used.add(hex.toLowerCase())
    result[name] = hex
  }
  return result
}

export function parseColorList(text: string): string[] {
  const seen = new Set<string>()
  return text
    .split(/[,;\n]+/)
    .map((value) => value.trim().replace(/\s+/g, " "))
    .filter(Boolean)
    .map((value) => value.replace(/\b\w/g, (char) => char.toUpperCase()))
    .filter((value) => {
      const key = value.toLowerCase()
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, 12)
}

export function parseSizeList(text: string): string[] {
  const seen = new Set<string>()
  return text
    .split(/[,;\n]+/)
    .map((value) => value.trim().replace(/\s+/g, " "))
    .filter(Boolean)
    .map((value) => (/^free\s*size$/i.test(value) ? "Free Size" : value.toUpperCase()))
    .filter((value) => {
      const key = value.toLowerCase()
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, 20)
}

/** Accept "S=5, M:10, L 8" or "all 0"; returns a complete size→stock map. */
export function parseStockInput(text: string, sizes: string[]): Record<string, number> | { error: string } {
  const stock: Record<string, number> = Object.fromEntries(sizes.map((size) => [size, 0]))
  const parts = text
    .replace(/\r/g, "")
    .split(/[,;\n]+/)
    .map((part) => part.trim())
    .filter(Boolean)
  if (!parts.length) return { error: "Send at least one size and quantity." }

  for (const part of parts) {
    if (/^(all|\*)\s*[:=]?\s*\d+$/i.test(part)) {
      const quantity = Number(part.match(/\d+/)?.[0])
      if (!Number.isSafeInteger(quantity) || quantity < 0) return { error: "Stock must be a whole number of 0 or more." }
      for (const size of sizes) stock[size] = quantity
      continue
    }
    const match = part.match(/^(.*?)\s*[:=]\s*(-?\d+)$/) ?? part.match(/^(.*?)\s+(-?\d+)$/)
    if (!match) return { error: `Could not read “${part}”. Use a format like S=5, M=10.` }
    const size = match[1].trim().toUpperCase()
    const quantity = Number(match[2])
    if (!Number.isSafeInteger(quantity) || quantity < 0) return { error: "Stock must be a whole number of 0 or more." }
    const canonical = sizes.find((value) => value.toUpperCase() === size)
    if (!canonical) return { error: `“${match[1].trim()}” is not one of the sizes you entered (${sizes.join(", ")}).` }
    stock[canonical] = quantity
  }
  return stock
}

export function parseInr(text: string): number | null {
  const cleaned = text.replace(/[₹,\s]/g, "")
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null
  const value = Number(cleaned)
  if (!Number.isFinite(value) || value <= 0 || value > 10_000_000) return null
  return value
}

export function inrToUsdCents(rupees: number): number {
  return inrCentsToUsdCents(Math.round(rupees * 100))
}

export function formatProductPrice(product: { priceCents: number; salePriceCents: number | null }): string {
  if (product.salePriceCents != null && product.salePriceCents < product.priceCents) {
    return `${formatInr(product.salePriceCents)} (MRP ${formatInr(product.priceCents)})`
  }
  return formatInr(product.priceCents)
}

export async function listCategories(): Promise<CategoryOption[]> {
  const rows = await db.category.findMany({
    select: { id: true, name: true, slug: true, subcategories: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  })
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    subcategories: Array.isArray(row.subcategories)
      ? (row.subcategories as Array<string | { name?: string }>)
          .map((value) => (typeof value === "string" ? value : value?.name ?? ""))
          .filter(Boolean)
      : [],
  }))
}

export async function getCategory(categoryId: string) {
  const category = await db.category.findUnique({
    where: { id: categoryId },
    select: { id: true, name: true, slug: true, subcategories: true },
  })
  if (!category) return null
  return {
    id: category.id,
    name: category.name,
    slug: category.slug,
    subcategories: Array.isArray(category.subcategories)
      ? (category.subcategories as Array<string | { name?: string }>)
          .map((value) => (typeof value === "string" ? value : value?.name ?? ""))
          .filter(Boolean)
      : [],
  }
}

export async function searchProducts(query: string, limit = 10): Promise<ProductSearchResult[]> {
  const term = query.trim()
  if (term.length < 2) return []
  const rows = await db.product.findMany({
    where: {
      OR: [
        { name: { contains: term } },
        { name: { contains: term.toLowerCase() } },
        { name: { contains: term.toUpperCase() } },
        { sku: { contains: term } },
        { sku: { contains: term.toUpperCase() } },
      ],
    },
    select: {
      id: true,
      name: true,
      sku: true,
      status: true,
      priceCents: true,
      salePriceCents: true,
      stock: true,
      slug: true,
      image: true,
      category: { select: { name: true } },
    },
    orderBy: { updatedAt: "desc" },
    take: Math.max(1, Math.min(limit, 20)),
  })
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    sku: row.sku,
    status: row.status,
    priceCents: row.priceCents,
    salePriceCents: row.salePriceCents,
    stock: row.stock,
    slug: row.slug,
    image: row.image,
    categoryName: row.category.name,
  }))
}

export async function getProductForTelegram(productId: string) {
  return db.product.findUnique({
    where: { id: productId },
    include: {
      category: { select: { id: true, name: true, slug: true } },
      variants: { orderBy: [{ type: "asc" }, { value: "asc" }] },
      productImages: { orderBy: { displayOrder: "asc" } },
      stockCells: { orderBy: [{ color: "asc" }, { size: "asc" }] },
    },
  })
}

export async function productUrl(slug: string): Promise<string> {
  return `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/products/${slug}`
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "product"
  )
}

async function uniqueSlug(name: string): Promise<string> {
  const base = slugify(name)
  let candidate = base
  for (let suffix = 2; suffix <= 100; suffix++) {
    const existing = await db.product.findUnique({ where: { slug: candidate }, select: { id: true } })
    if (!existing) return candidate
    candidate = `${base}-${suffix}`
  }
  return `${base}-${Date.now().toString(36)}`
}

async function uniqueSku(): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const candidate = `LT-${new Date().toISOString().slice(2, 10).replace(/-/g, "")}-${randomUUID().slice(0, 6).toUpperCase()}`
    const existing = await db.product.findUnique({ where: { sku: candidate }, select: { id: true } })
    if (!existing) return candidate
  }
  return `LT-${randomUUID().slice(0, 12).toUpperCase()}`
}

function variantSku(productSku: string, kind: string): string {
  return `${productSku}-${kind}-${randomUUID().slice(0, 6).toUpperCase()}`
}

function sizeTotals(draft: TelegramDraft): Record<string, number> {
  const totals: Record<string, number> = Object.fromEntries(draft.sizes.map((size) => [size, 0]))
  for (const color of draft.colors) {
    for (const size of draft.sizes) {
      totals[size] = (totals[size] ?? 0) + (draft.stock[color]?.[size] ?? 0)
    }
  }
  return totals
}

function colorTotals(draft: TelegramDraft): Record<string, number> {
  const totals: Record<string, number> = Object.fromEntries(draft.colors.map((color) => [color, 0]))
  for (const color of draft.colors) {
    for (const size of draft.sizes) {
      totals[color] = (totals[color] ?? 0) + (draft.stock[color]?.[size] ?? 0)
    }
  }
  return totals
}

function totalStock(draft: TelegramDraft): number {
  return draft.colors.reduce(
    (sum, color) => sum + draft.sizes.reduce((inner, size) => inner + (draft.stock[color]?.[size] ?? 0), 0),
    0,
  )
}

export function draftTotalStock(draft: TelegramDraft): number {
  return totalStock(draft)
}

export function draftStockSummary(draft: TelegramDraft): string {
  return draft.colors
    .map((color) => {
      const parts = draft.sizes.map((size) => `${size} ${draft.stock[color]?.[size] ?? 0}`)
      const subtotal = draft.sizes.reduce((sum, size) => sum + (draft.stock[color]?.[size] ?? 0), 0)
      return `${color} (${subtotal}): ${parts.join(", ")}`
    })
    .join("\n")
}

export async function createProductFromDraft(
  draft: TelegramDraft,
  actorId: string,
  status: "draft" | "active" = "draft",
) {
  if (!draft.name || draft.name.trim().length < 2) throw new ProductServiceError("Product name is missing.")
  if (!draft.categoryId) throw new ProductServiceError("Category is missing.")
  if (draft.sellingPriceInr == null) throw new ProductServiceError("Selling price is missing.")
  if (!draft.colors.length) throw new ProductServiceError("Add at least one colour.")
  if (!draft.sizes.length) throw new ProductServiceError("Add at least one size.")
  if (!draft.photos.length) throw new ProductServiceError("Add at least one product photo.")

  const category = await getCategory(draft.categoryId)
  if (!category) throw new ProductServiceError("That category no longer exists.")

  const sku = await uniqueSku()
  const slug = await uniqueSlug(draft.name)
  const priceCents = inrToUsdCents(draft.sellingPriceInr)
  const originalCents = draft.originalPriceInr ? inrToUsdCents(draft.originalPriceInr) : null
  const listPriceCents = originalCents && originalCents > priceCents ? originalCents : priceCents
  const salePriceCents = originalCents && originalCents > priceCents ? priceCents : null
  const sizeStock = sizeTotals(draft)
  const colorStock = colorTotals(draft)
  const hexes = colorHexes(draft.colors)
  const images = draft.photos.map((photo) => photo.url)

  const product = await db.$transaction(async (tx) => {
    const created = await tx.product.create({
      data: {
        name: draft.name!.trim(),
        slug,
        description: draft.description?.trim() || "",
        longDescription: draft.description?.trim() || "",
        features: [],
        brand: "Lakshimi Textiles",
        categoryId: category.id,
        subcategory: draft.subcategory ?? null,
        tags: [category.name.toLowerCase()],
        status,
        priceCents: listPriceCents,
        salePriceCents,
        currency: "USD",
        sku,
        stock: totalStock(draft),
        rating: 0,
        reviewCount: 0,
        specs: {},
        image: images[0]!,
        images,
        createdVia: "telegram",
        createdBy: actorId,
        variants: {
          create: [
            ...draft.sizes.map((size) => ({
              name: size,
              type: "size",
              value: size,
              stock: sizeStock[size] ?? 0,
              priceAdjustmentCents: 0,
              sku: variantSku(sku, "SZ"),
            })),
            ...draft.colors.map((color) => ({
              name: color,
              type: "color",
              value: hexes[color]!,
              stock: colorStock[color] ?? 0,
              priceAdjustmentCents: 0,
              sku: variantSku(sku, "CL"),
            })),
          ],
        },
        productImages: {
          create: draft.photos.map((photo, index) => ({
            url: photo.url,
            publicId: photo.publicId ?? null,
            displayOrder: index,
          })),
        },
        stockCells: {
          create: draft.colors.flatMap((color) =>
            draft.sizes.map((size) => ({
              color,
              size,
              stock: draft.stock[color]?.[size] ?? 0,
            })),
          ),
        },
      },
      select: { id: true, name: true, slug: true, sku: true, status: true },
    })
    return created
  })

  await logActivity({
    actorType: "telegram",
    actorId,
    action: "product.created",
    entityType: "product",
    entityId: product.id,
    meta: { name: product.name, sku: product.sku, status: product.status, source: "telegram" },
  })
  revalidateProductSurfaces(product.slug, category.slug)
  logger.info("telegram.product_created", { productId: product.id, sku: product.sku, by: actorId })
  return product
}

export interface ApplyUpdateInput {
  name?: string
  description?: string
  sellingPriceInr?: number
  originalPriceInr?: number | null
  categoryId?: string
  status?: string
  newImages?: UploadedImage[]
  removeImages?: boolean
}

export async function applyProductUpdate(productId: string, input: ApplyUpdateInput, actorId: string) {
  const current = await getProductForTelegram(productId)
  if (!current) throw new ProductServiceError("Product not found.")

  const data: Prisma.ProductUncheckedUpdateInput = {}
  if (input.name !== undefined) data.name = input.name.trim()
  if (input.description !== undefined) {
    data.description = input.description.trim()
    data.longDescription = input.description.trim()
  }
  if (input.categoryId !== undefined) {
    const category = await getCategory(input.categoryId)
    if (!category) throw new ProductServiceError("That category no longer exists.")
    data.categoryId = category.id
  }
  if (input.status !== undefined) {
    if (!["draft", "active", "archived"].includes(input.status)) throw new ProductServiceError("Invalid product status.")
    data.status = input.status
  }
  if (input.sellingPriceInr !== undefined || input.originalPriceInr !== undefined) {
    const sellingInr = input.sellingPriceInr ?? usdCentsToInrCents(current.salePriceCents ?? current.priceCents) / 100
    const originalInr =
      input.originalPriceInr === undefined
        ? current.salePriceCents != null
          ? usdCentsToInrCents(current.priceCents) / 100
          : null
        : input.originalPriceInr
    const sellingCents = inrToUsdCents(sellingInr)
    const originalCents = originalInr != null ? inrToUsdCents(originalInr) : null
    data.priceCents = originalCents && originalCents > sellingCents ? originalCents : sellingCents
    data.salePriceCents = originalCents && originalCents > sellingCents ? sellingCents : null
  }

  const previousImages: UploadedImage[] = current.productImages.map((image) => ({ url: image.url, publicId: image.publicId ?? undefined }))
  const newImages: UploadedImage[] = input.newImages ?? []
  const finalImages = input.removeImages
    ? newImages
    : [...previousImages, ...newImages]

  if (input.removeImages || newImages.length) {
    if (!finalImages.length) throw new ProductServiceError("A product needs at least one photo.")
    data.image = finalImages[0]!.url
    data.images = finalImages.map((image) => image.url)
  }

  const categoryForRevalidate = input.categoryId ?? current.category.id

  const updated = await db.$transaction(async (tx) => {
    if (input.removeImages || newImages.length) {
      await tx.productImage.deleteMany({ where: { productId } })
      if (finalImages.length) {
        await tx.productImage.createMany({
          data: finalImages.map((image, index) => ({
            productId,
            url: image.url,
            publicId: image.publicId ?? null,
            displayOrder: index,
          })),
        })
      }
    }
    return tx.product.update({
      where: { id: productId },
      data,
      select: { id: true, name: true, slug: true, sku: true, status: true, category: { select: { slug: true } } },
    })
  })

  await logActivity({
    actorType: "telegram",
    actorId,
    action: "product.updated",
    entityType: "product",
    entityId: productId,
    meta: { fields: Object.keys(data), images: finalImages.length },
  })
  revalidateProductSurfaces(updated.slug, updated.category.slug)
  logger.info("telegram.product_updated", { productId, by: actorId, fields: Object.keys(data) })

  // Clean up images that were removed from the product.
  const keptUrls = new Set(finalImages.map((image) => image.url))
  await Promise.all(previousImages.filter((image) => !keptUrls.has(image.url)).map(async (image) => {
    const { deleteUploadedImage } = await import("@/lib/cloudinary")
    await deleteUploadedImage(image)
  }))

  return { ...updated, categoryId: categoryForRevalidate }
}

export interface StockTarget {
  type: "cell" | "variant" | "product"
  id?: string
  label: string
  current: number
}

export async function listStockTargets(productId: string): Promise<StockTarget[]> {
  const product = await getProductForTelegram(productId)
  if (!product) return []
  if (product.stockCells.length) {
    return product.stockCells.map((cell) => ({
      type: "cell" as const,
      id: cell.id,
      label: `${cell.color} / ${cell.size}`,
      current: cell.stock,
    }))
  }
  return product.variants.map((variant) => ({
    type: "variant" as const,
    id: variant.id,
    label: `${variant.type === "color" ? "Colour" : "Size"} ${variant.name}`,
    current: variant.stock,
  }))
}

async function syncVariantTotals(tx: Prisma.TransactionClient, productId: string) {
  const cells = await tx.productStockCell.findMany({ where: { productId } })
  const product = await tx.product.findUnique({ where: { id: productId }, select: { variants: true } })
  if (!product) return
  const sizeTotalsMap = new Map<string, number>()
  const colorTotalsMap = new Map<string, number>()
  let total = 0
  for (const cell of cells) {
    total += cell.stock
    sizeTotalsMap.set(cell.size, (sizeTotalsMap.get(cell.size) ?? 0) + cell.stock)
    colorTotalsMap.set(cell.color, (colorTotalsMap.get(cell.color) ?? 0) + cell.stock)
  }
  for (const variant of product.variants) {
    if (variant.type === "size") {
      await tx.variant.update({ where: { id: variant.id }, data: { stock: sizeTotalsMap.get(variant.value) ?? 0 } })
    } else if (variant.type === "color") {
      await tx.variant.update({ where: { id: variant.id }, data: { stock: colorTotalsMap.get(variant.name) ?? 0 } })
    }
  }
  await tx.product.update({ where: { id: productId }, data: { stock: total } })
}

export async function setStock(target: StockTarget, quantity: number, actorId: string) {
  if (!Number.isSafeInteger(quantity) || quantity < 0) throw new ProductServiceError("Stock must be a whole number of 0 or more.")
  let productId: string | null = null
  const result = await db.$transaction(async (tx) => {
    if (target.type === "cell" && target.id) {
      const cell = await tx.productStockCell.findUnique({ where: { id: target.id } })
      if (!cell) throw new ProductServiceError("That stock combination no longer exists.")
      productId = cell.productId
      await tx.productStockCell.update({ where: { id: cell.id }, data: { stock: quantity } })
      await syncVariantTotals(tx, cell.productId)
      return { before: cell.stock, after: quantity }
    }
    if (target.type === "variant" && target.id) {
      const variant = await tx.variant.findUnique({ where: { id: target.id } })
      if (!variant) throw new ProductServiceError("That variant no longer exists.")
      productId = variant.productId
      await tx.variant.update({ where: { id: variant.id }, data: { stock: quantity } })
      const sizes = await tx.variant.findMany({ where: { productId: variant.productId, type: "size" }, select: { stock: true } })
      await tx.product.update({ where: { id: variant.productId }, data: { stock: sizes.reduce((sum, row) => sum + row.stock, 0) } })
      return { before: variant.stock, after: quantity }
    }
    if (target.type === "product") {
      const row = await tx.product.findUnique({ where: { id: target.id ?? "" }, select: { id: true, stock: true } })
      if (!row) throw new ProductServiceError("Product not found.")
      productId = row.id
      await tx.product.update({ where: { id: row.id }, data: { stock: quantity } })
      return { before: row.stock, after: quantity }
    }
    throw new ProductServiceError("No stock target selected.")
  })

  if (productId) {
    const product = await db.product.findUnique({ where: { id: productId }, select: { slug: true, name: true, category: { select: { slug: true } } } })
    if (product) revalidateProductSurfaces(product.slug, product.category.slug)
    await logActivity({
      actorType: "telegram",
      actorId,
      action: "stock.updated",
      entityType: "product",
      entityId: productId,
      meta: { target: target.label, before: result.before, after: result.after },
    })
  }
  logger.info("telegram.stock_updated", { productId, target: target.label, before: result.before, after: result.after, by: actorId })
  return result
}

export async function unpublishProduct(productId: string, actorId: string) {
  const product = await db.product.findUnique({
    where: { id: productId },
    select: { id: true, name: true, slug: true, sku: true, status: true, category: { select: { slug: true } } },
  })
  if (!product) throw new ProductServiceError("Product not found.")
  const updated = await db.product.update({ where: { id: productId }, data: { status: "archived" }, select: { id: true, name: true, sku: true, status: true, slug: true } })
  await logActivity({
    actorType: "telegram",
    actorId,
    action: "product.unpublished",
    entityType: "product",
    entityId: productId,
    meta: { previousStatus: product.status, status: updated.status },
  })
  revalidateProductSurfaces(product.slug, product.category.slug)
  logger.info("telegram.product_unpublished", { productId, by: actorId })
  return updated
}

export async function logActivity(input: {
  actorType: string
  actorId?: string
  action: string
  entityType: string
  entityId?: string
  meta?: Record<string, unknown>
}) {
  await db.activityLog
    .create({
      data: {
        actorType: input.actorType,
        actorId: input.actorId ?? null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        meta: input.meta ? (input.meta as Prisma.InputJsonValue) : undefined,
      },
    })
    .catch((error) => logger.warn("telegram.activity_log_failed", { error: error instanceof Error ? error.message : String(error) }))
}

/** Revalidate the customer + admin surfaces after a mutation. */
export function revalidateProductSurfaces(slug: string, categorySlug?: string) {
  const paths = ["/", "/products", "/admin", "/admin/products", `/products/${slug}`]
  if (categorySlug) paths.push(`/categories/${categorySlug}`)
  for (const path of paths) {
    try {
      revalidatePath(path)
    } catch (error) {
      // Polling/dev scripts run outside the Next request store; cache revalidation
      // is simply a no-op there.
      logger.warn("telegram.revalidate_failed", {
        path,
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }
}
