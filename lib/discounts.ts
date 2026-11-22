import "server-only"
import { db } from "@/lib/db"
import { roundHalfUp } from "@/lib/money"

// Server-side discount engine. Nothing about discounts is computed or trusted
// on the client. Rules:
//   - percentage: applied per eligible line, rounded half-up, summed
//   - fixed: min(value, eligible subtotal)
//   - free_shipping: zeroes the standard shipping rate (express never comped)
//   - scope: applicableCategories (category slugs); empty = whole order
//   - limits: total usageLimit (0 = unlimited), per-customer usagePerCustomer (0 = unlimited)
//   - stacking: stackable discounts all apply (on the ORIGINAL eligible amounts,
//     no compounding); at most one non-stackable applies — the one granting the
//     largest discount. Exclusive codes never combine with each other.

export interface PricingLine {
  productId: string
  variantId: string | null
  categorySlug: string
  /** unit price after salePrice/variant adjustment, before discounts, in cents */
  unitPriceCents: number
  quantity: number
}

export interface DiscountApplication {
  code: string
  type: string
  discountCents: number
  freeShipping: boolean
  description: string
}

export interface DiscountComputation {
  applications: DiscountApplication[]
  totalDiscountCents: number
  freeShipping: boolean
  rejected: Array<{ code: string; reason: string }>
}

const lineTotal = (l: PricingLine) => l.unitPriceCents * l.quantity

const eligibleSubtotal = (lines: PricingLine[], categories: string[]) =>
  lines.filter((l) => categories.length === 0 || categories.includes(l.categorySlug)).reduce((sum, l) => sum + lineTotal(l), 0)

function computeOne(code: string, lines: PricingLine[], type: string, value: number, applicableCategories: unknown, minOrderCents: number) {
  const categories = Array.isArray(applicableCategories) ? (applicableCategories as string[]) : []
  const eligible = eligibleSubtotal(lines, categories)
  const orderSubtotal = eligibleSubtotal(lines, [])
  if (orderSubtotal < minOrderCents) {
    return { ok: false as const, reason: `Requires a subtotal of at least $${(minOrderCents / 100).toFixed(2)}` }
  }
  if (eligible <= 0) {
    return { ok: false as const, reason: "No eligible items in this order" }
  }
  switch (type) {
    case "percentage": {
      const pct = Math.min(100, Math.max(0, value)) / 100
      // per-line rounding keeps totals exact under category scoping
      const discountCents = lines
        .filter((l) => categories.length === 0 || categories.includes(l.categorySlug))
        .reduce((sum, l) => sum + roundHalfUp(lineTotal(l) * pct), 0)
      return { ok: true as const, discountCents, freeShipping: false }
    }
    case "fixed":
      return { ok: true as const, discountCents: Math.min(value, eligible), freeShipping: false }
    case "free_shipping":
      return { ok: true as const, discountCents: 0, freeShipping: true }
    default:
      return { ok: false as const, reason: "Unsupported discount type" }
  }
}

export async function computeDiscounts(input: {
  codes: string[]
  lines: PricingLine[]
  customerId?: string | null
}): Promise<DiscountComputation> {
  const codes = [...new Set(input.codes.map((c) => c.trim().toUpperCase()).filter(Boolean))].slice(0, 5)
  const rejected: Array<{ code: string; reason: string }> = []
  if (codes.length === 0 || input.lines.length === 0) {
    return { applications: [], totalDiscountCents: 0, freeShipping: false, rejected }
  }

  const rows = await db.discount.findMany({ where: { code: { in: codes } } })
  const byCode = new Map(rows.map((r) => [r.code, r]))
  const orderSubtotal = eligibleSubtotal(input.lines, [])

  // Validate each code fully, then apply the stacking rule.
  interface Candidate {
    code: string
    type: string
    stackable: boolean
    description: string
    discountCents: number
    freeShipping: boolean
  }
  const valid: Candidate[] = []

  for (const code of codes) {
    const d = byCode.get(code)
    if (!d) { rejected.push({ code, reason: "Code not found" }); continue }
    if (d.status !== "active") { rejected.push({ code, reason: "Code is no longer active" }); continue }
    if (d.expiresAt && d.expiresAt <= new Date()) { rejected.push({ code, reason: "Code has expired" }); continue }
    if (d.usageLimit > 0 && d.usageCount >= d.usageLimit) { rejected.push({ code, reason: "Code has reached its usage limit" }); continue }
    if (d.usagePerCustomer > 0 && input.customerId) {
      const redemptions = await db.discountRedemption.count({ where: { discountId: d.id, customerId: input.customerId } })
      if (redemptions >= d.usagePerCustomer) { rejected.push({ code, reason: "You have already used this code" }); continue }
    }
    const result = computeOne(code, input.lines, d.type, d.value, d.applicableCategories, d.minOrderCents)
    if (!result.ok) { rejected.push({ code, reason: result.reason }); continue }
    valid.push({ code, type: d.type, stackable: d.stackable, description: d.description, discountCents: result.discountCents, freeShipping: result.freeShipping })
  }

  const stackable = valid.filter((v) => v.stackable)
  const exclusive = valid.filter((v) => !v.stackable)
  const bestExclusive = exclusive.length ? [exclusive.reduce((a, b) => (b.discountCents > a.discountCents ? b : a))] : []
  const applied = [...stackable, ...bestExclusive]

  // Cap at order subtotal; document that discounts never compound.
  let totalDiscountCents = 0
  for (const app of applied) {
    totalDiscountCents += app.discountCents
  }
  totalDiscountCents = Math.min(totalDiscountCents, orderSubtotal)

  // Reduce proportionally if caps kick in
  if (applied.length && totalDiscountCents < applied.reduce((s, a) => s + a.discountCents, 0)) {
    const sum = applied.reduce((s, a) => s + a.discountCents, 0)
    for (const app of applied) app.discountCents = Math.floor((app.discountCents / sum) * totalDiscountCents)
  }

  const freeShipping = applied.some((a) => a.freeShipping)
  return {
    applications: applied.map((a) => ({ code: a.code, type: a.type, discountCents: a.discountCents, freeShipping: a.freeShipping, description: a.description })),
    totalDiscountCents,
    freeShipping,
    rejected,
  }
}

/** Record redemptions after a paid order. Idempotent per (orderId, discountId). */
export async function recordRedemptions(orderId: string, codes: string[], customerId: string | null) {
  const upper = [...new Set(codes.map((c) => c.trim().toUpperCase()).filter(Boolean))]
  if (upper.length === 0) return
  const discounts = await db.discount.findMany({ where: { code: { in: upper } } })
  for (const d of discounts) {
    const existing = await db.discountRedemption.findFirst({ where: { discountId: d.id, orderId } })
    if (existing) continue
    await db.$transaction([
      db.discountRedemption.create({ data: { discountId: d.id, orderId, customerId } }),
      db.discount.update({ where: { id: d.id }, data: { usageCount: { increment: 1 } } }),
    ])
  }
}
