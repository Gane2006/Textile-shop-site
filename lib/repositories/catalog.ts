import "server-only"
import { cache } from "react"
import { db } from "@/lib/db"
import type { Prisma } from "@prisma/client"
import type { Product, Category, ProductVariant, Review, ProductQuestion } from "@/types"
import { searchProductIds } from "@/lib/search"

// Prisma rows → DTO consumed by UI components and the filter pipeline.
// Money crosses into the DTO as dollars (display only); integer cents stay on
// the *Cents fields for server math. Never do pricing from the DTO dollars.

export interface CatalogProduct extends Product {
  priceCents: number
  salePriceCents: number | null
  categorySlug: string
  availability: "in_stock" | "low_stock" | "out_of_stock"
}

type ProductRow = Prisma.ProductGetPayload<{ include: { variants: true; category: true } }>

const parseJsonArray = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === "string")
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value)
      return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : []
    } catch {
      return []
    }
  }
  return []
}

const parseSpecs = (value: unknown): Record<string, string> => {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, String(v)]))
  }
  return {}
}

export function toCatalogProduct(row: ProductRow): CatalogProduct {
  const availability = row.stock <= 0 ? "out_of_stock" : row.stock < 15 ? "low_stock" : "in_stock"
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    longDescription: row.longDescription || undefined,
    features: parseJsonArray(row.features),
    brand: row.brand,
    category: row.category.name,
    categorySlug: row.category.slug,
    subcategory: row.subcategory ?? undefined,
    tags: parseJsonArray(row.tags),
    status: row.status as "active" | "draft" | "archived",
    stock: row.stock,
    sku: row.sku,
    image: row.image,
    images: parseJsonArray(row.images),
    variants: row.variants.map((v): ProductVariant => ({
      id: v.id,
      name: v.name,
      type: v.type as "size" | "color",
      value: v.value,
      stock: v.stock,
      priceAdjustment: v.priceAdjustmentCents / 100,
    })),
    specs: parseSpecs(row.specs),
    rating: row.rating,
    reviewCount: row.reviewCount,
    createdAt: row.createdAt.toISOString(),
    price: row.priceCents / 100,
    salePrice: row.salePriceCents != null ? row.salePriceCents / 100 : undefined,
    priceCents: row.priceCents,
    salePriceCents: row.salePriceCents,
    availability,
  }
}

const include = { variants: true, category: true } as const

/**
 * All active products, newest first.
 *
 * Intentionally NOT wrapped in React `cache()`: the home page's deals rail must
 * always reflect products added/edited via Telegram or the admin dashboard.
 * The catalogue is small enough that a fresh query per render is cheap.
 */
export async function listActiveProducts(): Promise<CatalogProduct[]> {
  const rows = await db.product.findMany({ where: { status: "active" }, include, orderBy: { createdAt: "desc" } })
  // Sort in JS as well as SQL. Some bundled/runtime combinations drop the
  // driver-level ORDER BY, and the homepage deals rail depends on newest-first.
  rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
  return rows.map(toCatalogProduct)
}

export async function listCategories(): Promise<Category[]> {
  const rows = await db.category.findMany({ orderBy: { sortOrder: "asc" } })
  return rows.map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    description: c.description,
    image: c.image,
    subcategories: Array.isArray(c.subcategories)
      ? (c.subcategories as Array<{ name: string; slug: string }>)
      : [],
  }))
}

export async function getProductBySlug(slug: string): Promise<CatalogProduct | null> {
  const row = await db.product.findUnique({ where: { slug }, include })
  return row && row.status === "active" ? toCatalogProduct(row) : null
}

export async function getProductById(id: string): Promise<CatalogProduct | null> {
  const row = await db.product.findUnique({ where: { id }, include })
  return row ? toCatalogProduct(row) : null
}

/** FTS5 search preserving bm25 rank. */
export async function searchCatalog(query: string, limit = 24): Promise<CatalogProduct[]> {
  const ids = await searchProductIds(query, limit)
  if (ids.length === 0) return []
  const rows = await db.product.findMany({ where: { id: { in: ids }, status: "active" }, include })
  const order = new Map(ids.map((id, i) => [id, i]))
  return rows.map(toCatalogProduct).sort((a, b) => order.get(a.id)! - order.get(b.id)!)
}

export async function getProductsByIds(ids: string[]): Promise<CatalogProduct[]> {
  if (ids.length === 0) return []
  const rows = await db.product.findMany({ where: { id: { in: ids }, status: "active" }, include })
  const order = new Map(ids.map((id, i) => [id, i]))
  return rows.map(toCatalogProduct).sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
}

/** Same-category companions for cart/PDP rails. Falls back to trending when the cart is empty. */
export async function getRecommendations(productIds: string[], limit = 8): Promise<CatalogProduct[]> {
  if (productIds.length === 0) {
    const rows = await db.product.findMany({
      where: { status: "active" },
      include,
      orderBy: { reviewCount: "desc" },
      take: limit,
    })
    return rows.map(toCatalogProduct)
  }
  const sources = await db.product.findMany({
    where: { id: { in: productIds } },
    select: { categoryId: true },
  })
  const categoryIds = [...new Set(sources.map((s) => s.categoryId))]
  const rows = await db.product.findMany({
    where: { status: "active", categoryId: { in: categoryIds }, id: { notIn: productIds } },
    include,
    orderBy: { reviewCount: "desc" },
    take: limit,
  })
  return rows.map(toCatalogProduct)
}

// ─────────────────────────────────────────────────────────────
// Reviews, Questions, Bundles (PDP)
// ─────────────────────────────────────────────────────────────

export const getApprovedReviews = cache(async (productId: string): Promise<Review[]> => {
  const rows = await db.review.findMany({
    where: { productId, status: "approved" },
    orderBy: { createdAt: "desc" },
    take: 20,
  })
  return rows.map((r): Review => ({
    id: r.id,
    productId: r.productId,
    author: r.author,
    avatar: "", // initials avatar via AvatarFallback — no fake stock faces
    rating: r.rating,
    title: r.title,
    body: r.body,
    date: r.createdAt.toISOString(),
    verified: r.verifiedPurchase,
    helpful: r.helpful,
  }))
})

export const getApprovedQuestions = cache(async (productId: string): Promise<ProductQuestion[]> => {
  const rows = await db.question.findMany({
    where: { productId, status: "approved" },
    orderBy: { createdAt: "desc" },
    take: 20,
  })
  return rows.map((q): ProductQuestion => ({
    id: q.id,
    author: q.author,
    avatar: "",
    question: q.question,
    date: q.createdAt.toISOString(),
    answer: q.answer ?? undefined,
    helpful: q.helpful,
  }))
})

export const getBundleCompanions = cache(async (productId: string): Promise<CatalogProduct[]> => {
  const rows = await db.bundle.findMany({
    where: { productId },
    include: { companion: { include } },
  })
  return rows
    .map((b) => b.companion)
    .filter((c) => c.status === "active")
    .map(toCatalogProduct)
})

export const getRelatedProducts = cache(async (productId: string, categorySlug: string, limit = 4): Promise<CatalogProduct[]> => {
  const rows = await db.product.findMany({
    where: { status: "active", id: { not: productId }, category: { slug: categorySlug } },
    include,
    orderBy: { reviewCount: "desc" },
    take: limit,
  })
  return rows.map(toCatalogProduct)
})
