"use client"

import * as React from "react"
import Link from "next/link"
import { Loader2, Search } from "lucide-react"

import { apiFetch } from "@/lib/client-api"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

type SearchResult = {
  kind: "order" | "product" | "customer"
  id: string
  label: string
  detail: string
  href: string
}

type SearchResponse = { results: SearchResult[] }

export function AdminGlobalSearch() {
  const [query, setQuery] = React.useState("")
  const [results, setResults] = React.useState<SearchResult[]>([])
  const [open, setOpen] = React.useState(false)
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const boxRef = React.useRef<HTMLDivElement>(null)

  function updateQuery(next: string) {
    setQuery(next)
    setOpen(true)
    const q = next.trim()
    if (q.length < 2) {
      setResults([])
      setError(null)
      setLoading(false)
    } else {
      setLoading(true)
    }
  }

  function resetQuery() {
    setQuery("")
    setResults([])
    setError(null)
    setLoading(false)
    setOpen(false)
  }

  React.useEffect(() => {
    const q = query.trim()
    if (q.length < 2) return
    let active = true
    const timer = setTimeout(() => {
      apiFetch<SearchResponse>(`/api/admin/search?q=${encodeURIComponent(q)}`)
        .then((data) => {
          if (!active) return
          setResults(data.results)
          setError(null)
        })
        .catch(() => {
          if (!active) return
          setResults([])
          setError("Search unavailable. Try again.")
        })
        .finally(() => {
          if (active) setLoading(false)
        })
    }, 220)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [query])

  React.useEffect(() => {
    function onDocClick(event: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", onDocClick)
    return () => document.removeEventListener("mousedown", onDocClick)
  }, [])

  return (
    <div ref={boxRef} className="relative w-full max-w-md">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input
        value={query}
        onChange={(event) => updateQuery(event.target.value)}
        onFocus={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false)
        }}
        placeholder="Search orders, products, customers…"
        aria-label="Search orders, products and customers"
        className="h-9 bg-background/60 pl-9 text-sm"
      />
      {loading && <Loader2 className="absolute top-1/2 right-3 size-3.5 -translate-y-1/2 animate-spin text-muted-foreground" aria-hidden="true" />}
      {open && query.trim().length >= 2 && (
        <div className="absolute top-full right-0 left-0 z-50 mt-2 overflow-hidden rounded-xl border border-border bg-popover shadow-xl">
          {error ? (
            <p className="px-3 py-4 text-sm text-destructive">{error}</p>
          ) : !loading && results.length === 0 ? (
            <p className="px-3 py-4 text-sm text-muted-foreground">No matches for “{query.trim()}”.</p>
          ) : (
            <ul className="max-h-80 divide-y divide-border overflow-y-auto" role="listbox" aria-label="Search results">
              {results.map((result) => (
                <li key={`${result.kind}-${result.id}`} role="option" aria-selected={false}>
                  <Link
                    href={result.href}
                    onClick={resetQuery}
                    className={cn("flex items-center gap-3 px-3 py-2.5 text-sm transition-colors hover:bg-muted")}
                  >
                    <span className="w-16 shrink-0 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">{result.kind}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-foreground">{result.label}</span>
                      <span className="block truncate text-xs text-muted-foreground">{result.detail}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
