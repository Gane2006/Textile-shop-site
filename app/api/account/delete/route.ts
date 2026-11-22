import { NextResponse } from "next/server"
import { z } from "zod"
import { getSessionCustomer } from "@/lib/auth"
import { mutationGuard, clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { db } from "@/lib/db"
import { verifyPassword } from "@/lib/password"
import { logger } from "@/lib/logger"

export const dynamic = "force-dynamic"

const bodySchema = z.object({
  password: z.string().min(1).max(200),
  confirm: z.literal("DELETE"),
})

// GDPR Art. 17 — right to erasure. Transactional where possible. Orders are
// retained (accounting + fraud audit) but fully de-identified: email becomes a
// tombstone, address PII is scrubbed, the customer record itself is tombstoned
// so the email address can never be used to log in or be re-collected from it.
export async function POST(req: Request) {
  const guard = mutationGuard(req)
  if (!guard.ok) return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  const rl = await rateLimit("account-delete", clientIp(req), 5, 3600)
  if (!rl.allowed) return NextResponse.json({ error: { code: "rate_limited", message: "Too many attempts." } }, { status: 429 })
  const session = await getSessionCustomer()
  if (!session) return NextResponse.json({ error: { code: "not_authenticated", message: "Please sign in." } }, { status: 401 })

  const body = await req.json().catch(() => null)
  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "invalid_input", message: "Type your password and the word DELETE to confirm." } }, { status: 400 })
  }

  const customer = await db.customer.findUnique({ where: { id: session.id }, select: { passwordHash: true, email: true } })
  if (!customer?.passwordHash || !verifyPassword(parsed.data.password, customer.passwordHash)) {
    return NextResponse.json({ error: { code: "invalid_credentials", message: "Password incorrect — account not deleted." } }, { status: 400 })
  }

  const tombstoneEmail = `deleted-${session.id}@ember.invalid`
  await db.$transaction(async (tx) => {
    // Personal data we can remove outright
    await tx.session.deleteMany({ where: { customerId: session.id } })
    await tx.address.deleteMany({ where: { customerId: session.id } })
    await tx.wishlistItem.deleteMany({ where: { customerId: session.id } })
    await tx.savedForLaterItem.deleteMany({ where: { customerId: session.id } })
    await tx.fitProfile.deleteMany({ where: { customerId: session.id } })
    await tx.cart.deleteMany({ where: { customerId: session.id } })
    await tx.newsletterSubscriber.deleteMany({ where: { email: customer.email } })
    await tx.notifyRequest.deleteMany({ where: { email: customer.email } })
    // Reviews keep the row (integrity of ratings) but lose the author
    await tx.review.updateMany({ where: { customerId: session.id }, data: { author: "Deleted customer", customerId: null } })
    // Orders: scrub PII, keep financial legs
    const scrubbed = { name: "Deleted customer", street: "", city: "", state: "", zip: "", country: "", phone: "" }
    await tx.order.updateMany({
      where: { customerId: session.id },
      data: { customerId: null, email: tombstoneEmail, shippingAddress: scrubbed, billingAddress: scrubbed },
    })
    await tx.returnRequest.updateMany({ where: { customerId: session.id }, data: { customerId: null, email: tombstoneEmail } })
    // Tombstone the account itself
    await tx.customer.update({
      where: { id: session.id },
      data: {
        email: tombstoneEmail,
        name: "Deleted customer",
        phone: null,
        passwordHash: null,
        mfaSecret: null,
        mfaEnabled: false,
        marketingOptIn: false,
        fitGuaranteeOptIn: false,
        emailVerifiedAt: null,
      },
    })
  })

  logger.info("account.deleted", { customerId: session.id })
  return NextResponse.json({ ok: true })
}
