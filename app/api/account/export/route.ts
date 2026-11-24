import { NextResponse } from "next/server"
import { getSessionCustomer } from "@/lib/auth"
import { db } from "@/lib/db"
import { rateLimit } from "@/lib/rate-limit"
import { clientIp } from "@/lib/request-guards"

export const dynamic = "force-dynamic"

// GDPR Art. 15/20 — machine-readable export of everything we hold about you.
export async function GET(req: Request) {
  const rl = await rateLimit("export", clientIp(req), 5, 3600)
  if (!rl.allowed) return NextResponse.json({ error: { code: "rate_limited", message: "Too many export requests." } }, { status: 429 })
  const session = await getSessionCustomer()
  if (!session) return NextResponse.json({ error: { code: "not_authenticated", message: "Please sign in." } }, { status: 401 })

  const id = session.id
  const [profile, addresses, orders, wishlist, saved, fitProfile, reviews] = await Promise.all([
    db.customer.findUnique({ where: { id }, select: { email: true, name: true, phone: true, role: true, marketingOptIn: true, fitGuaranteeOptIn: true, emailVerifiedAt: true, createdAt: true } }),
    db.address.findMany({ where: { customerId: id } }),
    db.order.findMany({ where: { customerId: id }, include: { items: true, returnRequests: true }, orderBy: { createdAt: "desc" } }),
    db.wishlistItem.findMany({ where: { customerId: id } }),
    db.savedForLaterItem.findMany({ where: { customerId: id } }),
    db.fitProfile.findUnique({ where: { customerId: id } }),
    db.review.findMany({ where: { customerId: id } }),
  ])

  const payload = {
    exportedAt: new Date().toISOString(),
    account: profile,
    addresses,
    orders,
    wishlist,
    savedForLater: saved,
    fitProfile,
    reviews,
  }

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="lakshimi-textiles-export-${session.id}.json"`,
      "Cache-Control": "no-store",
    },
  })
}
