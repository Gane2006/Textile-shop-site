import { NextResponse } from "next/server"
import { destroySession } from "@/lib/auth"
import { clearGuestKey } from "@/lib/session"
import { mutationGuard } from "@/lib/request-guards"

export const dynamic = "force-dynamic"

export async function POST(req: Request) {
  const guard = mutationGuard(req)
  if (!guard.ok) return NextResponse.json({ error: { code: "forbidden", message: "Request not allowed." } }, { status: guard.status })
  await destroySession()
  await clearGuestKey()
  return NextResponse.json({ ok: true })
}
