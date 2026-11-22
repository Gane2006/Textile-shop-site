import { NextResponse } from "next/server"
import { mutationGuard, clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { db } from "@/lib/db"

export const dynamic = "force-dynamic"

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = mutationGuard(req)
  if (!guard.ok) return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  const rl = await rateLimit("helpful", clientIp(req), 30, 3600)
  if (!rl.allowed) return NextResponse.json({ error: { code: "rate_limited", message: "Too many votes." } }, { status: 429 })

  const { id } = await params
  try {
    const question = await db.question.update({ where: { id }, data: { helpful: { increment: 1 } }, select: { helpful: true } })
    return NextResponse.json({ ok: true, helpful: question.helpful })
  } catch {
    return NextResponse.json({ error: { code: "not_found", message: "Question not found." } }, { status: 404 })
  }
}
