import { NextResponse } from "next/server"

import { requireRole, AuthError } from "@/lib/auth"
import { clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { db } from "@/lib/db"

export const dynamic = "force-dynamic"

type Result = {
  kind: "order" | "product" | "customer"
  id: string
  label: string
  detail: string
  href: string
}

export async function GET(req: Request) {
  const rl = await rateLimit("admin-search", clientIp(req), 120, 60)
  if (!rl.allowed) {
    return NextResponse.json({ error: { code: "rate_limited", message: "Too many requests." } }, { status: 429 })
  }

  try {
    await requireRole("staff", "admin")
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.code === "not_authenticated" ? 401 : 403 },
      )
    }
    throw error
  }

  const q = new URL(req.url).searchParams.get("q")?.trim() ?? ""
  if (q.length < 2 || q.length > 100) return NextResponse.json({ results: [] })

  const [orders, products, customers] = await Promise.all([
    db.order.findMany({
      where: { OR: [{ orderNumber: { contains: q } }, { email: { contains: q } }] },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, orderNumber: true, email: true, status: true },
    }),
    db.product.findMany({
      where: { OR: [{ name: { contains: q } }, { sku: { contains: q } }, { slug: { contains: q } }] },
      orderBy: { name: "asc" },
      take: 5,
      select: { id: true, name: true, sku: true, slug: true, stock: true },
    }),
    db.customer.findMany({
      where: { OR: [{ name: { contains: q } }, { email: { contains: q } }] },
      orderBy: { name: "asc" },
      take: 5,
      select: { id: true, name: true, email: true, role: true },
    }),
  ])

  const results: Result[] = [
    ...orders.map((order) => ({
      kind: "order" as const,
      id: order.id,
      label: order.orderNumber,
      detail: `${order.email} · ${order.status}`,
      href: `/admin/orders/${order.id}`,
    })),
    ...products.map((product) => ({
      kind: "product" as const,
      id: product.id,
      label: product.name,
      detail: `${product.sku} · ${product.stock} in stock`,
      href: `/admin/products?q=${encodeURIComponent(product.sku)}`,
    })),
    ...customers.map((customer) => ({
      kind: "customer" as const,
      id: customer.id,
      label: customer.name,
      detail: `${customer.email} · ${customer.role}`,
      href: `/admin/orders?q=${encodeURIComponent(customer.email)}`,
    })),
  ]

  return NextResponse.json({ results })
}
