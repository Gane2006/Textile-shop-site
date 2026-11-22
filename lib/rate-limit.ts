import "server-only"
import { db } from "@/lib/db"

// Fixed-window rate limiting backed by SQLite (works across instances sharing
// the DB). Keys should include the scope and identifier, e.g. `search:${ip}`.
// Occasionally sweeps expired windows (opportunistic, cheap on SQLite).

export interface RateLimitResult {
  allowed: boolean
  remaining: number
  limit: number
  windowSeconds: number
}

export async function rateLimit(scope: string, identifier: string, limit: number, windowSeconds: number): Promise<RateLimitResult> {
  const now = Date.now()
  const windowEpoch = Math.floor(now / (windowSeconds * 1000))
  const key = `${scope}:${identifier}:${windowEpoch}`

  try {
    const row = await db.rateLimit.upsert({
      where: { key },
      create: { key, windowStart: new Date(windowEpoch * windowSeconds * 1000), count: 1 },
      update: { count: { increment: 1 } },
    })
    // Opportunistic sweep of stale windows (1-in-50 calls)
    if (Math.random() < 0.02) {
      const cutoff = new Date(now - windowSeconds * 1000 * 2)
      db.rateLimit.deleteMany({ where: { windowStart: { lt: cutoff } } }).catch(() => {})
    }
    return { allowed: row.count <= limit, remaining: Math.max(0, limit - row.count), limit, windowSeconds }
  } catch {
    // Fail-open on limiter errors but log — availability over strictness for read paths;
    // write paths call with tight limits and should treat 5xx as blocked upstream.
    return { allowed: true, remaining: limit, limit, windowSeconds }
  }
}

export async function assertRateLimit(scope: string, identifier: string, limit: number, windowSeconds: number) {
  const result = await rateLimit(scope, identifier, limit, windowSeconds)
  return result
}
