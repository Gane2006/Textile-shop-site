import { NextResponse } from "next/server"

import { AuthError, requireRole } from "@/lib/auth"
import { db } from "@/lib/db"
import { colorVariantRows, uniqueColorVariants } from "@/lib/admin-products"
import { logger } from "@/lib/logger"
import { clientIp, mutationGuard } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { adminProductCreateSchema } from "@/lib/validators"

export const dynamic = "force-dynamic"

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

export async function POST(req: Request) {
  const guard = mutationGuard(req)
  if (!guard.ok) {
    return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  }

  const rl = await rateLimit("admin-products-create", clientIp(req), 20, 60)
  if (!rl.allowed) {
    return NextResponse.json({ error: { code: "rate_limited", message: "Too many requests. Try again shortly." } }, { status: 429 })
  }

  let staff
  try {
    staff = await requireRole("staff", "admin")
  } catch (error) {
    if (error instanceof AuthError) {
      const status = error.code === "not_authenticated" ? 401 : 403
      return NextResponse.json({ error: { code: error.code, message: error.message } }, { status })
    }
    throw error
  }

  const body = await req.json().catch(() => null)
  const parsed = adminProductCreateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "invalid_input", message: parsed.error.issues[0]?.message ?? "Invalid product details." } },
      { status: 400 },
    )
  }

  const input = parsed.data
  if (input.salePriceCents !== null && input.salePriceCents !== undefined && input.salePriceCents >= input.priceCents) {
    return NextResponse.json(
      { error: { code: "invalid_input", message: "Sale price must be lower than the regular price." } },
      { status: 400 },
    )
  }

  const [category, duplicateSku] = await Promise.all([
    db.category.findUnique({ where: { id: input.categoryId }, select: { id: true, name: true } }),
    db.product.findUnique({ where: { sku: input.sku }, select: { id: true } }),
  ])
  if (!category) {
    return NextResponse.json({ error: { code: "not_found", message: "That category no longer exists." } }, { status: 404 })
  }
  if (duplicateSku) {
    return NextResponse.json({ error: { code: "conflict", message: `SKU ${input.sku} is already in use.` } }, { status: 409 })
  }

  const slug = await uniqueSlug(input.name)
  const newColors = uniqueColorVariants(input.colorVariants)
  const product = await db.product.create({
    data: {
      name: input.name,
      slug,
      description: input.description,
      longDescription: "",
      features: [],
      brand: input.brand,
      categoryId: category.id,
      subcategory: null,
      tags: [],
      status: input.status,
      priceCents: input.priceCents,
      salePriceCents: input.salePriceCents ?? null,
      currency: "USD",
      sku: input.sku,
      stock: input.stock,
      rating: 0,
      reviewCount: 0,
      specs: {},
      image: input.image,
      images: [input.image],
      variants: newColors.length > 0 ? { create: colorVariantRows(input.sku, newColors) } : undefined,
    },
    select: { id: true, name: true, slug: true, sku: true, status: true },
  })

  logger.info("admin.products.created", {
    productId: product.id,
    sku: product.sku,
    category: category.name,
    stock: input.stock,
    colorVariants: newColors.length,
    by: staff.id,
  })

  return NextResponse.json({ ok: true, product }, { status: 201 })
}
