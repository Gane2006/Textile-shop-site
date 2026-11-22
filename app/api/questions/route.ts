import { NextResponse } from "next/server"
import { questionSubmitSchema } from "@/lib/validators"
import { getSessionCustomer } from "@/lib/auth"
import { mutationGuard, clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { db } from "@/lib/db"
import { logger } from "@/lib/logger"

export const dynamic = "force-dynamic"

// Product Q&A. Questions are published unanswered immediately (storefront norm);
// staff answers from the admin/CRM are a follow-up surface.
export async function POST(req: Request) {
  const guard = mutationGuard(req)
  if (!guard.ok) return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  const rl = await rateLimit("questions", clientIp(req), 10, 3600)
  if (!rl.allowed) return NextResponse.json({ error: { code: "rate_limited", message: "Too many questions submitted. Try again later." } }, { status: 429 })

  const session = await getSessionCustomer()
  if (!session) return NextResponse.json({ error: { code: "not_authenticated", message: "Sign in to ask a question." } }, { status: 401 })

  const body = await req.json().catch(() => null)
  const parsed = questionSubmitSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "invalid_input", message: parsed.error.issues[0]?.message ?? "Invalid question." } }, { status: 400 })
  }
  const { productId, question } = parsed.data

  const product = await db.product.findUnique({ where: { id: productId }, select: { id: true } })
  if (!product) return NextResponse.json({ error: { code: "not_found", message: "Product not found." } }, { status: 404 })

  const created = await db.question.create({
    data: { productId, author: session.name, question: question.trim(), status: "approved" },
    select: { id: true },
  })

  logger.info("questions.submitted", { questionId: created.id, productId, customerId: session.id })
  return NextResponse.json({ ok: true, id: created.id }, { status: 201 })
}
