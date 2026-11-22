import "server-only"
import { db } from "@/lib/db"
import { computeTotals } from "@/lib/pricing"
import type { PricingLine } from "@/lib/discounts"
import { availableStock } from "@/lib/inventory"
import { getAuthToken, getCartSessionId, setCartSessionId, getGuestKey, ensureGuestKey } from "@/lib/session"
import { sha256 } from "@/lib/session"
import type { SelectedVariant } from "@/lib/validators"
import type { ShippingMethodId } from "@/lib/shipping"

// Server-owned cart. Guests: a signed anonymous cookie identifies the cart row.
// Signed-in users: cart keyed by customerId (one active cart). Guest carts are
// merged into the account cart at login (see mergeGuestCartOnLogin).
// Totals are computed here — never on the client.

export interface CartLineDTO {
  lineId: string
  productId: string
  slug: string
  name: string
  image: string
  brand: string
  quantity: number
  selectedVariants: SelectedVariant[]
  variantLabel: string
  variantId: string | null
  unitPriceCents: number
  listPriceCents: number
  lineTotalCents: number
  availableStock: number
  onSale: boolean
}

export interface SavedLineDTO {
  savedId: string
  productId: string
  slug: string
  name: string
  image: string
  brand: string
  quantity: number
  selectedVariants: SelectedVariant[]
  variantLabel: string
  unitPriceCents: number
  listPriceCents: number
  onSale: boolean
}

export interface CartSnapshot {
  cartId: string | null
  items: CartLineDTO[]
  savedForLater: SavedLineDTO[]
  count: number
  currency: "USD"
  subtotalCents: number
  discountCodes: string[]
  applications: Array<{ code: string; type: string; discountCents: number; freeShipping: boolean; description: string }>
  rejectedDiscounts: Array<{ code: string; reason: string }>
  totalDiscountCents: number
  discountedSubtotalCents: number
  estimatedShippingCents: number
  estimatedTaxCents: number
  estimatedTaxRate: number
  estimatedTotalCents: number
  freeShippingApplied: boolean
}

const variantSignature = (variants: SelectedVariant[]) =>
  [...variants].sort((a, b) => `${a.type}:${a.value}`.localeCompare(`${b.type}:${b.value}`)).map((v) => `${v.type}:${v.value}`).join("|")

const variantLabel = (variants: SelectedVariant[]) =>
  variants.length ? variants.map((v) => v.value).join(" · ") : "One size"

interface ResolvedLine {
  product: { id: string; slug: string; name: string; brand: string; image: string; status: string; priceCents: number; salePriceCents: number | null }
  categorySlug: string
  variantId: string | null
  adjustmentCents: number
  trackedStock: number
}

/** Resolve a selection against the product's variant rows + current price. */
async function resolveLine(productId: string, selectedVariants: SelectedVariant[], quantity: number): Promise<ResolvedLine> {
  const product = await db.product.findUnique({
    where: { id: productId },
    include: { variants: true, category: { select: { slug: true } } },
  })
  if (!product) throw new CartError("product_not_found", "That product no longer exists.")
  if (product.status !== "active") throw new CartError("product_unavailable", "This product is no longer available.")

  let adjustmentCents = 0
  let trackedStock: number = product.stock
  let variantId: string | null = null
  let sizeTracked = false

  for (const selection of selectedVariants) {
    const variant = product.variants.find((v) => v.type === selection.type && v.value.toLowerCase() === selection.value.toLowerCase())
    if (!variant) throw new CartError("variant_not_found", `"${selection.value}" is not a valid option for ${product.name}.`)
    adjustmentCents += variant.priceAdjustmentCents
    if (selection.type === "size") {
      variantId = variant.id
      trackedStock = variant.stock
      sizeTracked = true
    } else if (!sizeTracked) {
      variantId = variant.id
      trackedStock = Math.min(trackedStock, variant.stock)
    } else {
      trackedStock = Math.min(trackedStock, variant.stock)
    }
  }

  return {
    product: {
      id: product.id,
      slug: product.slug,
      name: product.name,
      brand: product.brand,
      image: product.image,
      status: product.status,
      priceCents: product.priceCents,
      salePriceCents: product.salePriceCents,
    },
    categorySlug: product.category.slug,
    variantId,
    adjustmentCents,
    trackedStock,
  }
}

export class CartError extends Error {
  constructor(public code: string, message: string) {
    super(message)
    this.name = "CartError"
  }
}

async function currentIdentity(): Promise<{ customerId: string | null; guestCartId: string | null }> {
  const token = await getAuthToken()
  if (token) {
    const session = await db.session.findUnique({ where: { tokenHash: sha256(token) }, select: { customerId: true, expiresAt: true } })
    if (session && session.expiresAt > new Date()) return { customerId: session.customerId, guestCartId: null }
  }
  const guestCartId = await getCartSessionId()
  return { customerId: null, guestCartId }
}

async function findCart(identity: { customerId: string | null; guestCartId: string | null }) {
  if (identity.customerId) {
    return db.cart.findUnique({ where: { customerId: identity.customerId } })
  }
  if (identity.guestCartId) {
    const cart = await db.cart.findUnique({ where: { id: identity.guestCartId } })
    if (cart && !cart.customerId) return cart
  }
  return null
}

/** Read-only snapshot for renders. Never creates a cart. */
export async function getCartSnapshot(shippingMethod: ShippingMethodId = "standard"): Promise<CartSnapshot> {
  const identity = await currentIdentity()
  const cart = await findCart(identity)
  if (!cart) return emptySnapshot()

  const [cartItems, savedItems] = await Promise.all([
    db.cartItem.findMany({
      where: { cartId: cart.id },
      include: { product: { include: { variants: true, category: { select: { slug: true } } } } },
      orderBy: { createdAt: "asc" },
    }),
    identity.customerId
      ? db.savedForLaterItem.findMany({ where: { customerId: identity.customerId }, include: { product: true }, orderBy: { addedAt: "asc" } })
      : identity.guestCartId
        ? db.savedForLaterItem.findMany({ where: { sessionId: identity.guestCartId }, include: { product: true }, orderBy: { addedAt: "asc" } })
        : [],
  ])

  const items: CartLineDTO[] = []
  const pricingLines: PricingLine[] = []

  for (const item of cartItems) {
    const selectedVariants = parseSelected(item.selectedVariants)
    const resolved = await resolveLine(item.productId, selectedVariants, item.quantity)
    const base = resolved.product.salePriceCents ?? resolved.product.priceCents
    const unitPriceCents = Math.max(0, base + resolved.adjustmentCents)
    const listPriceCents = resolved.product.priceCents + resolved.adjustmentCents
    const available = await availableStock(item.productId, resolved.variantId)
    items.push({
      lineId: item.id,
      productId: item.productId,
      slug: resolved.product.slug,
      name: resolved.product.name,
      image: resolved.product.image,
      brand: resolved.product.brand,
      quantity: item.quantity,
      selectedVariants,
      variantLabel: variantLabel(selectedVariants),
      variantId: resolved.variantId,
      unitPriceCents,
      listPriceCents,
      lineTotalCents: unitPriceCents * item.quantity,
      availableStock: available,
      onSale: resolved.product.salePriceCents != null,
    })
    pricingLines.push({
      productId: item.productId,
      variantId: resolved.variantId,
      categorySlug: resolved.categorySlug,
      unitPriceCents,
      quantity: item.quantity,
    })
  }

  const discountCodes = parseCodes(cart.discountCodes)
  const totals = await computeTotals({
    lines: pricingLines,
    discountCodes,
    shippingMethod,
    shipToCountry: "US", // estimate until checkout collects the real address
    shipToState: null,
    customerId: identity.customerId,
  })

  const savedForLater: SavedLineDTO[] = savedItems.map((saved) => {
    const selectedVariants = parseSelected(saved.selectedVariants)
    const base = saved.product.salePriceCents ?? saved.product.priceCents
    return {
      savedId: saved.id,
      productId: saved.productId,
      slug: saved.product.slug,
      name: saved.product.name,
      image: saved.product.image,
      brand: saved.product.brand,
      quantity: saved.quantity,
      selectedVariants,
      variantLabel: variantLabel(selectedVariants),
      unitPriceCents: base,
      listPriceCents: saved.product.priceCents,
      onSale: saved.product.salePriceCents != null,
    }
  })

  return {
    cartId: cart.id,
    items,
    savedForLater,
    count: items.reduce((sum, i) => sum + i.quantity, 0),
    currency: "USD",
    subtotalCents: totals.subtotalCents,
    discountCodes: totals.applications.map((a) => a.code),
    applications: totals.applications,
    rejectedDiscounts: totals.rejectedDiscounts,
    totalDiscountCents: totals.totalDiscountCents,
    discountedSubtotalCents: totals.discountedSubtotalCents,
    estimatedShippingCents: totals.shippingCents,
    estimatedTaxCents: totals.taxCents,
    estimatedTaxRate: totals.taxRate,
    estimatedTotalCents: totals.totalCents,
    freeShippingApplied: totals.freeShipping,
  }
}

const emptySnapshot = (): CartSnapshot => ({
  cartId: null,
  items: [],
  savedForLater: [],
  count: 0,
  currency: "USD",
  subtotalCents: 0,
  discountCodes: [],
  applications: [],
  rejectedDiscounts: [],
  totalDiscountCents: 0,
  discountedSubtotalCents: 0,
  estimatedShippingCents: 0,
  estimatedTaxCents: 0,
  estimatedTaxRate: 0,
  estimatedTotalCents: 0,
  freeShippingApplied: false,
})

const parseSelected = (value: unknown): SelectedVariant[] => {
  if (!Array.isArray(value)) return []
  return value.filter(
    (v): v is SelectedVariant =>
      typeof v === "object" && v !== null && (v as SelectedVariant).type !== undefined && typeof (v as SelectedVariant).value === "string",
  )
}

const parseCodes = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []

/** Mutation-time: find or create the cart; guests get a fresh signed cookie. */
async function ensureCart(): Promise<{ cartId: string; customerId: string | null }> {
  const identity = await currentIdentity()
  if (identity.customerId) {
    const cart = await db.cart.upsert({
      where: { customerId: identity.customerId },
      create: { customerId: identity.customerId, discountCodes: [] },
      update: {},
    })
    return { cartId: cart.id, customerId: identity.customerId }
  }
  const existing = await findCart(identity)
  if (existing) return { cartId: existing.id, customerId: null }
  const cart = await db.cart.create({ data: { discountCodes: [] } })
  await setCartSessionId(cart.id)
  return { cartId: cart.id, customerId: null }
}

export async function addToCart(input: { productId: string; quantity: number; selectedVariants: SelectedVariant[] }) {
  const { cartId } = await ensureCart()
  const resolved = await resolveLine(input.productId, input.selectedVariants, input.quantity)
  const available = await availableStock(input.productId, resolved.variantId)

  const signature = variantSignature(input.selectedVariants)
  const existingLines = await db.cartItem.findMany({ where: { cartId, productId: input.productId } })
  const existing = existingLines.find((l) => variantSignature(parseSelected(l.selectedVariants)) === signature)

  const newQuantity = (existing?.quantity ?? 0) + input.quantity
  if (newQuantity > available) {
    throw new CartError("insufficient_stock", available === 0 ? "This selection is out of stock." : `Only ${available} left in stock.`)
  }

  if (existing) {
    await db.cartItem.update({ where: { id: existing.id }, data: { quantity: newQuantity } })
  } else {
    await db.cartItem.create({
      data: {
        cartId,
        productId: input.productId,
        variantId: resolved.variantId,
        quantity: newQuantity,
        selectedVariants: input.selectedVariants,
      },
    })
  }
  return getCartSnapshot()
}

export async function updateCartItemQuantity(lineId: string, quantity: number) {
  const { cartId } = await ensureCart()
  const line = await db.cartItem.findUnique({ where: { id: lineId } })
  if (!line || line.cartId !== cartId) throw new CartError("line_not_found", "That cart line no longer exists.")
  if (quantity <= 0) {
    await db.cartItem.delete({ where: { id: lineId } })
    return getCartSnapshot()
  }
  const resolved = await resolveLine(line.productId, parseSelected(line.selectedVariants), quantity)
  const available = await availableStock(line.productId, resolved.variantId)
  if (quantity > available) throw new CartError("insufficient_stock", `Only ${available} left in stock.`)
  await db.cartItem.update({ where: { id: lineId }, data: { quantity } })
  return getCartSnapshot()
}

export async function removeCartLine(lineId: string) {
  const { cartId } = await ensureCart()
  await db.cartItem.deleteMany({ where: { id: lineId, cartId } })
  return getCartSnapshot()
}

export async function applyDiscountCode(code: string) {
  const { cartId, customerId } = await ensureCart()
  const cart = await db.cart.findUniqueOrThrow({ where: { id: cartId }, include: { items: true } })
  const current = parseCodes(cart.discountCodes)
  const normalized = code.trim().toUpperCase()
  if (current.includes(normalized)) return getCartSnapshot()
  const next = [...current, normalized].slice(0, 4)
  // single write — validation happens inside getCartSnapshot via computeTotals
  await db.cart.update({ where: { id: cartId }, data: { discountCodes: next } })
  const snapshot = await getCartSnapshot()
  // if the code was rejected, surface that (keep stored codes so user sees the reason)
  void customerId
  return snapshot
}

export async function removeDiscountCode(code: string) {
  const { cartId } = await ensureCart()
  const cart = await db.cart.findUniqueOrThrow({ where: { id: cartId } })
  const normalized = code.trim().toUpperCase()
  const next = parseCodes(cart.discountCodes).filter((c) => c !== normalized)
  await db.cart.update({ where: { id: cartId }, data: { discountCodes: next } })
  return getCartSnapshot()
}

export async function saveLineForLater(lineId: string) {
  const { cartId, customerId } = await ensureCart()
  const identity = await currentIdentity()
  const line = await db.cartItem.findUnique({ where: { id: lineId } })
  if (!line || line.cartId !== cartId) throw new CartError("line_not_found", "That cart line no longer exists.")
  const guestKey = customerId ? null : await ensureGuestKey()
  const data = {
    customerId: customerId ?? null,
    sessionId: customerId ? null : guestKey,
    productId: line.productId,
    quantity: line.quantity,
    selectedVariants: line.selectedVariants as object,
  }
  await db.$transaction([
    db.savedForLaterItem.create({ data }),
    db.cartItem.delete({ where: { id: lineId } }),
  ])
  return getCartSnapshot()
}

export async function restoreSavedLine(savedId: string) {
  const { cartId, customerId } = await ensureCart()
  const identity = await currentIdentity()
  const guestKey = await getGuestKey()
  const saved = await db.savedForLaterItem.findUnique({ where: { id: savedId } })
  if (!saved) throw new CartError("saved_not_found", "That saved item no longer exists.")
  const owns = customerId ? saved.customerId === customerId : saved.sessionId === guestKey
  if (!owns) throw new CartError("saved_not_found", "That saved item no longer exists.")
  const selectedVariants = parseSelected(saved.selectedVariants)
  const resolved = await resolveLine(saved.productId, selectedVariants, saved.quantity)
  const available = await availableStock(saved.productId, resolved.variantId)
  if (saved.quantity > available) throw new CartError("insufficient_stock", "That item is out of stock right now.")
  const signature = variantSignature(selectedVariants)
  const existingLines = await db.cartItem.findMany({ where: { cartId, productId: saved.productId } })
  const existing = existingLines.find((l) => variantSignature(parseSelected(l.selectedVariants)) === signature)
  await db.$transaction(async (tx) => {
    if (existing) {
      await tx.cartItem.update({ where: { id: existing.id }, data: { quantity: existing.quantity + saved.quantity } })
    } else {
      await tx.cartItem.create({
        data: { cartId, productId: saved.productId, variantId: resolved.variantId, quantity: saved.quantity, selectedVariants },
      })
    }
    await tx.savedForLaterItem.delete({ where: { id: savedId } })
  })
  return getCartSnapshot()
}

export async function removeSavedLine(savedId: string) {
  const { customerId } = await ensureCart()
  const identity = await currentIdentity()
  const guestKey = await getGuestKey()
  await db.savedForLaterItem.deleteMany({ where: customerId ? { id: savedId, customerId } : { id: savedId, sessionId: guestKey ?? "" } })
  return getCartSnapshot()
}

export async function clearCart(cartId: string) {
  await db.$transaction([
    db.cartItem.deleteMany({ where: { cartId } }),
    db.cart.update({ where: { id: cartId }, data: { discountCodes: [] } }),
  ])
}

/** Merge a guest cart + wishlist into the freshly signed-in customer's account. */
export async function mergeGuestCartOnLogin(customerId: string) {
  const guestCartId = await getCartSessionId()
  if (!guestCartId) return
  const guestCart = await db.cart.findUnique({ where: { id: guestCartId }, include: { items: true } })
  if (!guestCart || guestCart.customerId) return

  const customerCart = await db.cart.upsert({
    where: { customerId },
    create: { customerId, discountCodes: [] },
    update: {},
    include: { items: true },
  })

  await db.$transaction(async (tx) => {
    for (const line of guestCart.items) {
      const selectedVariants = parseSelected(line.selectedVariants)
      const signature = variantSignature(selectedVariants)
      const target = customerCart.items.find(
        (t) => t.productId === line.productId && variantSignature(parseSelected(t.selectedVariants)) === signature,
      )
      if (target) {
        await tx.cartItem.update({ where: { id: target.id }, data: { quantity: { increment: line.quantity } } })
      } else {
        await tx.cartItem.create({
          data: {
            cartId: customerCart.id,
            productId: line.productId,
            variantId: line.variantId,
            quantity: line.quantity,
            selectedVariants: line.selectedVariants as object,
          },
        })
      }
    }
    // carry over discount codes
    const mergedCodes = [...new Set([...parseCodes(customerCart.discountCodes), ...parseCodes(guestCart.discountCodes)])].slice(0, 4)
    await tx.cart.update({ where: { id: customerCart.id }, data: { discountCodes: mergedCodes } })
    await tx.cartItem.deleteMany({ where: { cartId: guestCart.id } })
    await tx.cart.delete({ where: { id: guestCart.id } })
    // (guest saved-for-later + wishlist are merged via mergeGuestOnLogin using the guest key)
  })
}
