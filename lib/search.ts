import "server-only"
import { db } from "@/lib/db"
import { logger } from "@/lib/logger"

// FTS5-backed catalog search. The MATCH expression is built from sanitized
// tokens ([a-z0-9]+, stopwords dropped, prefix-quoted) — never from raw user
// input — and executed with bound parameters.

const STOPWORDS = new Set(["the", "a", "an", "and", "or", "for", "of", "to", "in", "is", "it", "on", "at", "by", "with"])

export function buildMatchQuery(raw: string): string | null {
  const tokens = raw.toLowerCase().match(/[a-z0-9]+/g)?.filter((t) => t.length >= 2 && !STOPWORDS.has(t)).slice(0, 6) ?? []
  if (tokens.length === 0) return null
  return tokens.map((t) => `"${t}"*`).join(" OR ")
}

export async function searchProductIds(raw: string, limit = 24): Promise<string[]> {
  const match = buildMatchQuery(raw)
  if (!match) return []
  try {
    const rows = await db.$queryRawUnsafe<Array<{ product_id: string }>>(
      `SELECT product_id FROM products_fts WHERE products_fts MATCH ? ORDER BY bm25(products_fts) LIMIT ?`,
      match,
      limit,
    )
    return rows.map((r) => r.product_id)
  } catch (error) {
    logger.error("search.fts_failed", { error: error instanceof Error ? error.message : String(error), query: raw.slice(0, 64) })
    return []
  }
}

/** Log a submitted search (trending source). Best-effort, never throws. */
export async function logSearch(raw: string) {
  const query = raw.trim().toLowerCase().slice(0, 80)
  if (query.length < 2) return
  try {
    await db.searchLog.create({ data: { query } })
  } catch {
    // search logging must never break search
  }
}

/** Trending = most-submitted queries in the last 30 days (min 2 hits). */
export async function trendingSearches(limit = 6): Promise<Array<{ term: string; count: number }>> {
  const since = new Date(Date.now() - 30 * 86_400_000)
  const rows = await db.searchLog.groupBy({
    by: ["query"],
    where: { createdAt: { gt: since } },
    _count: { query: true },
    having: { query: { _count: { gte: 2 } } },
    orderBy: { _count: { query: "desc" } },
    take: limit,
  })
  return rows.map((r) => ({ term: r.query, count: r._count.query }))
}
