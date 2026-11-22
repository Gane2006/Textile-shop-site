import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { searchCatalog } from "@/lib/repositories/catalog"
import { rateLimit } from "@/lib/rate-limit"
import { logSearch } from "@/lib/search"

export const dynamic = "force-dynamic"

const querySchema = z.object({
  q: z.string().trim().min(1).max(80),
})

/** Lightweight FTS5-backed autocomplete for the header search. */
export async function GET(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown"
  const verdict = await rateLimit("search-suggest", ip, 60, 60)
  if (!verdict.allowed) {
    return NextResponse.json({ error: { message: "Too many requests" } }, { status: 429 })
  }

  const parsed = querySchema.safeParse({ q: request.nextUrl.searchParams.get("q") ?? "" })
  if (!parsed.success) {
    return NextResponse.json({ items: [] })
  }

  const products = await searchCatalog(parsed.data.q, 6).catch(() => [])
  await logSearch(parsed.data.q).catch(() => undefined)

  return NextResponse.json({
    items: products.map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      brand: p.brand,
      image: p.image,
      category: p.category,
      priceCents: p.priceCents,
      salePriceCents: p.salePriceCents,
    })),
  })
}
