import "server-only"
import { db } from "@/lib/db"
import { getAuthToken, getGuestKey, ensureGuestKey, sha256 } from "@/lib/session"
import { toCatalogProduct, type CatalogProduct } from "@/lib/repositories/catalog"

// Server-owned wishlist. Signed-in: keyed by customerId. Guest: keyed by the
// hashed guest token from the ember_guest cookie (created lazily on first write).

export interface WishlistSnapshotItem {
  id: string
  productId: string
  addedAt: string
  product: CatalogProduct
  previousPriceCents: number | null
}

async function identityKey(create: boolean): Promise<{ customerId: string | null; guestKey: string | null }> {
  const token = await getAuthToken()
  if (token) {
    const session = await db.session.findUnique({ where: { tokenHash: sha256(token) }, select: { customerId: true, expiresAt: true } })
    if (session && session.expiresAt > new Date()) return { customerId: session.customerId, guestKey: null }
  }
  const guestKey = create ? await ensureGuestKey() : await getGuestKey()
  return { customerId: null, guestKey }
}

export async function getWishlist(): Promise<WishlistSnapshotItem[]> {
  const key = await identityKey(false)
  const where = key.customerId ? { customerId: key.customerId } : key.guestKey ? { sessionId: key.guestKey } : null
  if (!where) return []
  const rows = await db.wishlistItem.findMany({
    where,
    include: { product: { include: { variants: true, category: true } } },
    orderBy: { addedAt: "desc" },
  })
  return rows.map((row) => ({
    id: row.id,
    productId: row.productId,
    addedAt: row.addedAt.toISOString(),
    product: toCatalogProduct(row.product),
    previousPriceCents: row.previousPriceCents,
  }))
}

export async function addToWishlist(productId: string) {
  const key = await identityKey(true)
  const product = await db.product.findUnique({ where: { id: productId }, select: { id: true, priceCents: true } })
  if (!product) throw new Error("product_not_found")
  const data = key.customerId
    ? { customerId: key.customerId, productId, previousPriceCents: product.priceCents, sessionId: null }
    : { sessionId: key.guestKey!, productId, previousPriceCents: product.priceCents, customerId: null }
  if (key.customerId) {
    await db.wishlistItem.upsert({
      where: { customerId_productId: { customerId: key.customerId, productId } },
      create: data,
      update: {},
    })
  } else {
    await db.wishlistItem.deleteMany({ where: { sessionId: key.guestKey!, productId } })
    await db.wishlistItem.create({ data })
  }
  return { added: true }
}

export async function removeFromWishlist(productId: string) {
  const key = await identityKey(false)
  if (key.customerId) {
    await db.wishlistItem.deleteMany({ where: { customerId: key.customerId, productId } })
  } else if (key.guestKey) {
    await db.wishlistItem.deleteMany({ where: { sessionId: key.guestKey, productId } })
  }
  return { removed: true }
}

export async function mergeWishlistOnLogin(customerId: string) {
  const guestKey = await getGuestKey()
  if (!guestKey) return
  const guestRows = await db.wishlistItem.findMany({ where: { sessionId: guestKey } })
  for (const row of guestRows) {
    await db.wishlistItem.upsert({
      where: { customerId_productId: { customerId, productId: row.productId } },
      create: { customerId, productId: row.productId, previousPriceCents: row.previousPriceCents, sessionId: null },
      update: {},
    })
  }
  await db.wishlistItem.deleteMany({ where: { sessionId: guestKey } })
}
