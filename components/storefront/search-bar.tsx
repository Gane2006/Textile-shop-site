"use client"

import { useState, useRef, useCallback, useEffect } from "react"
import Link from "next/link"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { Input } from "@/components/ui/input"
import { Search, Loader2 } from "lucide-react"
import { useCurrency } from "@/components/currency-provider"

interface SuggestItem {
  id: string
  name: string
  slug: string
  brand: string
  image: string
  category: string
  priceCents: number
  salePriceCents: number | null
}

// FTS5-backed autocomplete. The dropdown never blocks typing; a stale
// response is dropped via a request id check. Enter navigates to /search.
export function SearchBar() {
  const router = useRouter()
  const { formatUsdCents } = useCurrency()
  const [query, setQuery] = useState("")
  const [items, setItems] = useState<SuggestItem[]>([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const blurTimeout = useRef<ReturnType<typeof setTimeout>>(null)
  const requestId = useRef(0)

  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) {
      queueMicrotask(() => { setItems([]); setLoading(false) })
      return
    }
    const id = ++requestId.current
    queueMicrotask(() => setLoading(true))
    const handle = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search/suggest?q=${encodeURIComponent(q)}`)
        if (!res.ok) throw new Error()
        const json = (await res.json()) as { items: SuggestItem[] }
        if (requestId.current === id) setItems(json.items)
      } catch {
        if (requestId.current === id) setItems([])
      } finally {
        if (requestId.current === id) setLoading(false)
      }
    }, 150)
    return () => clearTimeout(handle)
  }, [query])

  const handleBlur = useCallback(() => {
    blurTimeout.current = setTimeout(() => setOpen(false), 200)
  }, [])

  const handleFocus = useCallback(() => {
    if (blurTimeout.current) clearTimeout(blurTimeout.current)
    setOpen(true)
  }, [])

  function submitSearch() {
    const q = query.trim()
    if (!q) return
    setOpen(false)
    router.push(`/search?q=${encodeURIComponent(q)}`)
  }

  return (
    <div className="relative w-full max-w-lg" onBlur={handleBlur} onFocus={handleFocus}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      {loading && (
        <Loader2 className="absolute right-9 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-hidden />
      )}
      <Input
        type="search"
        placeholder="Search products..."
        value={query}
        onChange={(e) => { setQuery(e.target.value); setOpen(true) }}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submitSearch() } }}
        className="pl-9"
        aria-label="Search products"
        autoComplete="off"
      />
      {query.trim() && open && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-xl border border-rule bg-card">
          {items.length > 0 ? (
            <>
              <ul className="py-1">
                {items.map((product) => (
                  <li key={product.id}>
                    <Link
                      href={`/products/${product.slug}`}
                      onClick={() => { setQuery(""); setOpen(false) }}
                      className="flex items-center gap-3 px-3 py-2 text-sm transition-colors hover:bg-accent hover:text-accent-foreground"
                    >
                      <div className="relative size-8 shrink-0 overflow-hidden rounded-xl bg-muted">
                        <Image src={product.image} alt="" fill sizes="32px" className="object-cover" />
                      </div>
                      <div className="min-w-0">
                        <span className="block line-clamp-1 font-medium text-foreground">{product.name}</span>
                        <span className="block text-xs text-muted-foreground">{product.brand}</span>
                      </div>
                      <span className="ml-auto shrink-0 text-xs font-semibold text-foreground">
                        {formatUsdCents(product.salePriceCents ?? product.priceCents)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <button
                onClick={submitSearch}
                className="flex w-full items-center justify-center border-t border-border px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                View all results for &ldquo;{query.trim()}&rdquo;
              </button>
            </>
          ) : (
            <div className="px-3 py-6 text-center text-sm text-muted-foreground">
              {loading ? "Searching…" : <>No products found for &ldquo;{query.trim()}&rdquo;</>}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
