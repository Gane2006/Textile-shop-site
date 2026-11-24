import type { Prisma } from "@prisma/client"
import { NextResponse } from "next/server"

import { AuthError, requireRole } from "@/lib/auth"
import { db } from "@/lib/db"
import { logger } from "@/lib/logger"
import { clientIp, mutationGuard } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { adminProductUpdateSchema } from "@/lib/validators"

export const dynamic = "force-dynamic"

type RouteContext = { params: Promise<{ id: string }> }

async function authorize(req: Request, bucket: string) {
  const guard = mutationGuard(req)
  if (!guard.ok) {
    return { error: NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status }) }
  }

  const rl = await rateLimit(bucket, clientIp(req), 20, 60)
  if (!rl.allowed) {
    return { error: NextResponse.json({ error: { code: "rate_limited", message: "Too many requests. Try again shortly." } }, { status: 429 }) }
  }

  try {
    return { staff: await requireRole("staff", "admin") }
  } catch (error) {
    if (error instanceof AuthError) {
      const status = error.code === "not_authenticated" ? 401 : 403
      return { error: NextResponse.json({ error: { code: error.code, message: error.message } }, { status }) }
    }
    throw error
  }
}

export async function PATCH(req: Request, { params }: RouteContext) {
  const auth = await authorize(req, "admin-products-update")
  if ("error" in auth) return auth.error

  const { id } = await params
  const body = await req.json().catch(() => null)
  const parsed = adminProductUpdateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "invalid_input", message: parsed.error.issues[0]?.message ?? "Invalid product details." } },
      { status: 400 },
    )
  }

  const input = parsed.data
  if (input.salePriceCents != null && input.salePriceCents >= input.priceCents) {
    return NextResponse.json(
      { error: { code: "invalid_input", message: "Sale price must be lower than the regular price." } },
      { status: 400 },
    )
  }

  const current = await db.product.findUnique({
    where: { id },
    select: { id: true, name: true, sku: true, image: true, images: true },
  })
  if (!current) {
    return NextResponse.json({ error: { code: "not_found", message: "Product not found." } }, { status: 404 })
  }

  const [category, duplicateSku] = await Promise.all([
    db.category.findUnique({ where: { id: input.categoryId }, select: { id: true, name: true } }),
    db.product.findFirst({ where: { sku: input.sku, NOT: { id } }, select: { id: true } }),
  ])
  if (!category) {
    return NextResponse.json({ error: { code: "not_found", message: "That category no longer exists." } }, { status: 404 })
  }
  if (duplicateSku) {
    return NextResponse.json({ error: { code: "conflict", message: `SKU ${input.sku} is already in use.` } }, { status: 409 })
  }

  // Keep the slug stable so existing storefront links keep working. A multi-image
  // gallery is left alone; single-image products follow the edited primary image.
  const data: Prisma.ProductUpdateInput = {
    name: input.name,
    sku: input.sku,
    category: { connect: { id: category.id } },
    brand: input.brand,
    status: input.status,
    priceCents: input.priceCents,
    salePriceCents: input.salePriceCents ?? null,
    stock: input.stock,
    description: input.description,
    image: input.image,
  }
  if (!Array.isArray(current.images) || current.images.length <= 1) {
    data.images = [input.image]
  }

  const product = await db.product.update({
    where: { id },
    data,
    select: { id: true, name: true, sku: true, status: true },
  })

  logger.info("admin.products.updated", {
    productId: product.id,
    sku: product.sku,
    previousSku: current.sku,
    status: product.status,
    by: auth.staff.id,
  })

  return NextResponse.json({ ok: true, product })
}

export async function DELETE(req: Request, { params }: RouteContext) {
  const auth = await authorize(req, "admin-products-delete")
  if ("error" in auth) return auth.error

  const { id } = await params
  const product = await db.product.findUnique({
    where: { id },
    select: { id: true, name: true, sku: true },
  })
  if (!product) {
    return NextResponse.json({ error: { code: "not_found", message: "Product not found." } }, { status: 404 })
  }

  // Cart items have ON DELETE RESTRICT, so remove them in the same transaction.
  // Variants, reviews, questions, wishlists, reservations and notify requests
  // cascade in the database; order lines are preserved with productId = null.
  const cartItems = await db.cartItem.count({ where: { productId: id } })
  await db.$transaction([
    db.cartItem.deleteMany({ where: { productId: id } }),
    db.product.delete({ where: { id } }),
  ])

  logger.info("admin.products.deleted", {
    productId: product.id,
    sku: product.sku,
    name: product.name,
    cartItemsRemoved: cartItems,
    by: auth.staff.id,
  })

  return NextResponse.json({ ok: true })
}
