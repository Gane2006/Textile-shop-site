import { NextResponse } from "next/server"
import { mutationGuard, clientIp } from "@/lib/request-guards"
import { rateLimit } from "@/lib/rate-limit"
import { CartError } from "@/lib/cart"
import { logger } from "@/lib/logger"

// Shared plumbing for cart mutations: origin guard + rate limit + error mapping.

export async function cartMutation(
  req: Request,
  scope: string,
  run: () => Promise<unknown>,
): Promise<NextResponse> {
  const guard = mutationGuard(req)
  if (!guard.ok) return NextResponse.json({ error: { code: guard.error, message: "Request not allowed." } }, { status: guard.status })

  const limit = await rateLimit(`cart:${scope}`, clientIp(req), 120, 60)
  if (!limit.allowed) {
    return NextResponse.json({ error: { code: "rate_limited", message: "Too many requests — slow down a moment." } }, { status: 429, headers: { "Retry-After": "60" } })
  }

  try {
    const snapshot = await run()
    return NextResponse.json(snapshot)
  } catch (error) {
    if (error instanceof CartError) {
      const status = error.code === "insufficient_stock" ? 409 : error.code.endsWith("not_found") ? 404 : 400
      return NextResponse.json({ error: { code: error.code, message: error.message } }, { status })
    }
    logger.error("cart.mutation_failed", { scope, error: error instanceof Error ? error.message : String(error) })
    return NextResponse.json({ error: { code: "internal", message: "Something went wrong. Please try again." } }, { status: 500 })
  }
}

export const jsonError = (code: string, message: string, status: number) =>
  NextResponse.json({ error: { code, message } }, { status })
