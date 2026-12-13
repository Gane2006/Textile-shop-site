/**
 * Dev seed — populates the dev/test database from data/seed.ts (the original
 * demo dataset) plus demo accounts, discounts, garment fit profiles and demo
 * orders. NOT for production. Run: npm run db:seed
 *
 * Idempotent: wipes and re-creates all rows inside one transaction.
 */
import { PrismaClient } from "@prisma/client"
import { hashPassword } from "../lib/password"
import { normalizeBody } from "../lib/fit/scoring"
import {
  categories,
  products,
  reviews,
  productQuestions,
  productBundles,
} from "../data/seed"

const prisma = new PrismaClient()

const toCents = (n: number) => Math.round(n * 100)

const SIZE_ORDER = ["XS", "S", "M", "L", "XL", "2XL"]
const APPAREL = new Set(["T-Shirts", "Shirts", "Tops", "Dresses", "Outerwear", "Skirts", "Trousers"])

function garmentFor(product: (typeof products)[number], size: string) {
  const idx = SIZE_ORDER.indexOf(size)
  const name = `${product.name} ${(product.tags ?? []).join(" ")}`.toLowerCase()
  const fitIntent: "slim" | "true-to-size" | "relaxed" | "oversized" =
    /oversiz/.test(name) ? "oversized" : /relax/.test(name) ? "relaxed" : /slim/.test(name) ? "slim" : "true-to-size"
  const stretchPct = /linen/.test(name) ? 2 : /denim|jeans/.test(name) ? 6 : /tee|jersey|knit|cotton/.test(name) ? 18 : /stretch/.test(name) ? 25 : 5
  const fabricGsm = /linen/.test(name) ? 170 : /denim/.test(name) ? 340 : /knit|sweater/.test(name) ? 300 : /t-shirt|tee/.test(name) ? 160 : 210
  const isDress = product.subcategory === "Dresses"
  const isBottom = product.subcategory === "Trousers" || product.subcategory === "Skirts"
  const isTrouser = product.subcategory === "Trousers"

  if (isTrouser) {
    const waistInches = Number(size)
    const waistCm = Number.isFinite(waistInches) ? waistInches * 2.54 : 84
    return {
      size,
      garmentWaist: +(waistCm + 2).toFixed(1), // 2cm ease, waistband speaks for itself
      garmentHip: +(waistCm + 2 + 22 + (fitIntent === "relaxed" ? 6 : 0)).toFixed(1),
      garmentInseam: 81,
      garmentRise: fitIntent === "relaxed" ? 30 : 27.5,
      stretchPct, fabricGsm, fitIntent,
      modelHeightCm: 183, modelSize: "32",
    }
  }

  const base = idx >= 0 ? idx : 2
  const relaxedBump = fitIntent === "relaxed" ? 4 : fitIntent === "oversized" ? 8 : fitIntent === "slim" ? -3 : 0
  const garment: Record<string, unknown> = {
    size,
    garmentChest: 100 + base * 5.5 + relaxedBump,
    garmentShoulder: 42 + base * 2.2 + (relaxedBump !== 0 ? relaxedBump / 4 : 0),
    garmentSleeve: 59 + base * 1.6,
    garmentLength: (isDress ? 118 : 66) + base * 2 + (isDress ? base * 2 : 0),
    stretchPct, fabricGsm, fitIntent,
    modelHeightCm: 183, modelSize: "M",
  }
  if (isDress || product.subcategory === "Skirts") {
    garment.garmentHip = 92 + base * 5.5 + relaxedBump
  }
  if (isBottom) {
    garment.garmentInseam = isDress ? undefined : 79 + base * 1.5
    garment.garmentRise = 27 + base * 0.8
    delete garment.garmentChest
    delete garment.garmentShoulder
    delete garment.garmentSleeve
    delete garment.garmentLength
  }
  return garment
}

async function main() {
  console.log("Seeding database…")

  // Wipe in FK-safe order
  await prisma.$transaction([
    prisma.fitOutcome.deleteMany(),
    prisma.returnRequest.deleteMany(),
    prisma.stockReservation.deleteMany(),
    prisma.orderItem.deleteMany(),
    prisma.order.deleteMany(),
    prisma.discountRedemption.deleteMany(),
    prisma.discount.deleteMany(),
    prisma.review.deleteMany(),
    prisma.question.deleteMany(),
    prisma.bundle.deleteMany(),
    prisma.garmentFitProfile.deleteMany(),
    prisma.notifyRequest.deleteMany(),
    prisma.cartItem.deleteMany(),
    prisma.cart.deleteMany(),
    prisma.wishlistItem.deleteMany(),
    prisma.savedForLaterItem.deleteMany(),
    prisma.fitProfile.deleteMany(),
    prisma.verificationToken.deleteMany(),
    prisma.session.deleteMany(),
    prisma.address.deleteMany(),
    prisma.outboxEmail.deleteMany(),
    prisma.webhookEvent.deleteMany(),
    prisma.rateLimit.deleteMany(),
    prisma.newsletterSubscriber.deleteMany(),
    prisma.variant.deleteMany(),
    prisma.product.deleteMany(),
    prisma.category.deleteMany(),
    prisma.customer.deleteMany(),
  ])

  // Categories
  const categoryIds = new Map<string, string>()
  for (const [i, c] of categories.entries()) {
    const created = await prisma.category.create({
      data: {
        id: c.id,
        name: c.name,
        slug: c.slug,
        description: c.description,
        image: c.image,
        sortOrder: i,
        subcategories: c.subcategories as object[],
      },
    })
    categoryIds.set(c.slug, created.id) // keyed by slug: raw data mixes "Men" / "footwear"
  }
  console.log(`  categories: ${categories.length}`)

  // Products + variants
  let variantCount = 0
  for (const [i, p] of products.entries()) {
    const categoryId = categoryIds.get(p.category.toLowerCase())
    if (!categoryId) throw new Error(`No category for ${p.category}`)
    await prisma.product.create({
      data: {
        id: p.id,
        name: p.name,
        slug: p.slug,
        description: p.description,
        longDescription: p.longDescription ?? "",
        features: p.features ?? [],
        brand: p.brand,
        categoryId,
        subcategory: p.subcategory ?? null,
        tags: p.tags ?? [],
        status: p.status,
        priceCents: toCents(p.price),
        salePriceCents: p.salePrice != null ? toCents(p.salePrice) : null,
        sku: p.sku,
        stock: 100 + (i % 7) * 12 - (i % 3 === 0 ? 90 : 0), // some intentionally thin/out
        rating: p.rating,
        reviewCount: p.reviewCount,
        specs: (p.specs ?? {}) as object,
        image: p.image,
        images: p.images ?? [],
        createdAt: new Date(p.createdAt),
        variants: {
          create: p.variants.map((v, j) => ({
            id: v.id,
            name: v.name,
            type: v.type,
            value: v.value,
            stock: v.stock,
            priceAdjustmentCents: toCents(v.priceAdjustment),
            sku: `${p.sku}-${v.type === "size" ? "SZ" : "CL"}${j + 1}`,
          })),
        },
      },
    })
    variantCount += p.variants.length
  }
  console.log(`  products: ${products.length}, variants: ${variantCount}`)

  // Bundles
  for (const b of productBundles) {
    for (const companionId of b.companionIds) {
      await prisma.bundle.create({ data: { productId: b.productId, companionId } })
    }
  }
  console.log(`  bundles: ${productBundles.length}`)

  // Reviews (approved) + questions
  for (const r of reviews) {
    await prisma.review.create({
      data: {
        id: r.id,
        productId: r.productId!,
        author: r.author,
        rating: r.rating,
        title: r.title,
        body: r.body,
        status: "approved",
        verifiedPurchase: r.verified,
        helpful: r.helpful ?? 0,
        createdAt: new Date(r.date),
      },
    })
  }
  for (const q of productQuestions) {
    await prisma.question.create({
      data: {
        id: q.id,
        productId: "prod-001", // demo Q&A anchored to the Oxford shirt (seed data has no productId)
        author: q.author,
        question: q.question,
        answer: q.answer ?? null,
        status: "approved",
        helpful: q.helpful,
        createdAt: new Date(q.date),
      },
    })
  }
  console.log(`  reviews: ${reviews.length}, questions: ${productQuestions.length}`)

  // Discounts — real rows, enforced server-side
  const now = Date.now()
  const day = 86_400_000
  const discounts = [
    { code: "WELCOME10", description: "10% off your first order", type: "percentage", value: 10, minOrderCents: 0, usageLimit: 0, usagePerCustomer: 1, applicableCategories: [], stackable: false, status: "active", expiresAt: new Date(now + 90 * day) },
    { code: "VIP20", description: "VIP members: 20% off orders over ₹12,510", type: "percentage", value: 20, minOrderCents: 15_000, usageLimit: 500, usagePerCustomer: 2, applicableCategories: [], stackable: false, status: "active", expiresAt: new Date(now + 180 * day) },
    { code: "CLOTHES15", description: "15% off apparel (men + women)", type: "percentage", value: 15, minOrderCents: 0, usageLimit: 0, usagePerCustomer: 0, applicableCategories: ["men", "women"], stackable: true, status: "active", expiresAt: new Date(now + 60 * day) },
    { code: "FREESHIP", description: "Free standard shipping (orders over ₹2,085)", type: "free_shipping", value: 0, minOrderCents: 2_500, usageLimit: 1000, usagePerCustomer: 3, applicableCategories: [], stackable: true, status: "active", expiresAt: new Date(now + 30 * day) },
    { code: "SUMMER25", description: "Expired seasonal code (kept for audit history)", type: "percentage", value: 25, minOrderCents: 0, usageLimit: 100, usagePerCustomer: 1, applicableCategories: [], stackable: false, status: "expired", expiresAt: new Date(now - 30 * day) },
  ]
  for (const d of discounts) {
    await prisma.discount.create({ data: { ...d, applicableCategories: d.applicableCategories } })
  }
  console.log(`  discounts: ${discounts.length}`)

  // Garment fit profiles for apparel products with size variants
  let fitCount = 0
  for (const p of products) {
    if (!APPAREL.has(p.subcategory ?? "")) continue
    const sizeVariants = p.variants.filter((v) => v.type === "size")
    for (const v of sizeVariants) {
      const g = garmentFor(p, v.value) as {
        garmentChest?: number; garmentLength?: number; garmentSleeve?: number
        garmentInseam?: number; garmentRise?: number; garmentWaist?: number
        garmentHip?: number; garmentShoulder?: number
        stretchPct: number; fabricGsm: number; fitIntent: string
        modelHeightCm?: number; modelSize?: string
      }
      await prisma.garmentFitProfile.create({
        data: {
          productId: p.id,
          size: v.value,
          garmentChest: g.garmentChest ?? null,
          garmentLength: g.garmentLength ?? null,
          garmentSleeve: g.garmentSleeve ?? null,
          garmentInseam: g.garmentInseam ?? null,
          garmentRise: g.garmentRise ?? null,
          garmentWaist: g.garmentWaist ?? null,
          garmentHip: g.garmentHip ?? null,
          garmentShoulder: g.garmentShoulder ?? null,
          stretchPct: g.stretchPct,
          fabricGsm: g.fabricGsm,
          fitIntent: g.fitIntent,
          modelHeightCm: g.modelHeightCm ?? null,
          modelSize: g.modelSize ?? null,
        },
      })
      fitCount++
    }
  }
  console.log(`  garment fit profiles: ${fitCount}`)

  // Demo accounts (never in production)
  if (process.env.SEED_DEMO_USERS !== "false") {
    const passwordHash = hashPassword("Demo1234!")
    const adminHash = hashPassword("Admin1234!")
    const staffHash = hashPassword("Staff1234!")
    const demo = await prisma.customer.create({
      data: {
        email: "demo@ember.example",
        name: "Demo Customer",
        passwordHash,
        role: "customer",
        emailVerifiedAt: new Date(),
        marketingOptIn: true,
        addresses: {
          create: [
            { label: "Home", name: "Demo Customer", street: "12 Residency Road", city: "Bengaluru", state: "KA", zip: "560025", country: "IN", phone: "+91 98000 00000", isDefault: true },
          ],
        },
      },
    })
    await prisma.customer.create({
      data: { email: "admin@ember.example", name: "Lakshimi Textiles Admin", passwordHash: adminHash, role: "admin", emailVerifiedAt: new Date() },
    })
    await prisma.customer.create({
      data: { email: "staff@ember.example", name: "Lakshimi Textiles Staff", passwordHash: staffHash, role: "staff", emailVerifiedAt: new Date() },
    })

    // Demo Fit Passport (vector of a ~100cm-chest, 175cm-tall body)
    const vector = normalizeBody({ chest: 100, waist: 82, hip: 97, inseam: 79, shoulder: 45, height: 175 })
    await prisma.fitProfile.create({
      data: {
        customerId: demo.id,
        // Raw body measurements are NOT persisted — only the anonymous vector.
        fitVector: vector,
        preferredFit: "true-to-size",
        unit: "cm",
        consentAt: new Date(),
      },
    })

    // Demo orders for admin analytics + exchange flow
    const oxford = products.find((p) => p.id === "prod-001")!
    const sneaker = products.find((p) => p.id === "prod-021")!
    const dress = products.find((p) => p.id === "prod-011")!
    const order1 = await prisma.order.create({
      data: {
        orderNumber: "EM-2026-000001",
        customerId: demo.id,
        email: demo.email,
        status: "delivered",
        paymentStatus: "paid",
        subtotalCents: toCents(oxford.price) + toCents(sneaker.salePrice ?? sneaker.price),
        discountCents: 0,
        shippingCents: 0,
        taxCents: toCents((oxford.price + (sneaker.salePrice ?? sneaker.price)) * 0.08),
        totalCents: toCents((oxford.price + (sneaker.salePrice ?? sneaker.price)) * 1.08),
        shippingMethod: "standard",
        shippingAddress: { name: "Demo Customer", street: "12 Residency Road", city: "Bengaluru", state: "KA", zip: "560025", country: "IN" },
        trackingNumber: "UPS1Z999AA10123456784",
        notes: [],
        fitGuarantee: true,
        createdAt: new Date(Date.now() - 21 * day),
        items: {
          create: [
            { productId: oxford.id, name: oxford.name, image: oxford.image, variantLabel: "Size M · Navy", quantity: 1, unitPriceCents: toCents(oxford.price) },
            { productId: sneaker.id, name: sneaker.name, image: sneaker.image, variantLabel: "Size US 9", quantity: 1, unitPriceCents: toCents(sneaker.salePrice ?? sneaker.price) },
          ],
        },
      },
      include: { items: true },
    })
    // One historical "doesn't fit → exchanged up" outcome for the Oxford shirt
    await prisma.returnRequest.create({
      data: {
        rmaCode: "RMA-DEMO01",
        orderId: order1.id,
        customerId: demo.id,
        email: demo.email,
        type: "exchange",
        reason: "doesnt-fit",
        details: "Sleeves a touch short; sized up.",
        items: [{ name: oxford.name, quantity: 1, reason: "doesnt-fit" }],
        status: "completed",
        refundMethod: "original",
        refundCents: 0,
        createdAt: new Date(Date.now() - 14 * day),
      },
    })
    await prisma.fitOutcome.create({
      data: { orderId: order1.id, orderItemId: order1.items[0].id, productId: oxford.id, size: "M", result: "exchanged-up" },
    })

    const order2 = await prisma.order.create({
      data: {
        orderNumber: "EM-2026-000002",
        customerId: demo.id,
        email: demo.email,
        status: "processing",
        paymentStatus: "paid",
        subtotalCents: toCents(dress.price),
        discountCents: toCents(dress.price * 0.1),
        shippingCents: 599,
        taxCents: toCents(dress.price * 0.08),
        totalCents: toCents(dress.price * 0.9 + 5.99 + dress.price * 0.08),
        discountCode: "WELCOME10",
        shippingMethod: "standard",
        shippingAddress: { name: "Demo Customer", street: "12 Residency Road", city: "Bengaluru", state: "KA", zip: "560025", country: "IN" },
        notes: [],
        createdAt: new Date(Date.now() - 2 * day),
        items: {
          create: [
            { productId: dress.id, name: dress.name, image: dress.image, variantLabel: "Size S · Floral", quantity: 1, unitPriceCents: toCents(dress.price) },
          ],
        },
      },
    })
    await prisma.discountRedemption.create({
      data: { discountId: (await prisma.discount.findUniqueOrThrow({ where: { code: "WELCOME10" } })).id, orderId: order2.id, customerId: demo.id },
    })
    console.log("  demo users + demo orders seeded")
  }

  console.log("Seed complete.")
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
