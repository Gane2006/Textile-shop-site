"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Progress } from "@/components/ui/progress"
import { Ruler, Sparkles, ChevronRight, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"

interface SizeResult {
  size: string
  score: number
  label: string
  notes: string[]
  warnings: string[]
}

interface ScoreResponse {
  hasProfile: boolean
  available?: boolean
  reason?: string
  recommendedSize?: string | null
  confidence?: "low" | "medium" | "high"
  summary?: string
  results?: SizeResult[]
}

// Fit Passport panel on the PDP. Fetches the server-side assessment (the
// ISR'd page stays cacheable). When the shopper has no profile yet we render
// an honest invitation instead of fake numbers.
export function FitScorePanel({ productId }: { productId: string }) {
  const [state, setState] = useState<"loading" | "ready" | "no-profile" | "no-fit-data" | "signed-out" | "error">("loading")
  const [data, setData] = useState<ScoreResponse | null>(null)

  useEffect(() => {
    let alive = true
    fetch(`/api/fit/score?productId=${encodeURIComponent(productId)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((json: ScoreResponse) => {
        if (!alive) return
        if (!json.hasProfile) {
          setState(json.reason === "not_authenticated" ? "signed-out" : "no-profile")
          return
        }
        if (!json.available) {
          setState("no-fit-data")
          return
        }
        setData(json)
        setState("ready")
      })
      .catch(() => alive && setState("error"))
    return () => {
      alive = false
    }
  }, [productId])

  if (state === "loading") {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-border p-4 text-sm text-muted-foreground" aria-live="polite">
        <Loader2 className="size-4 animate-spin" /> Checking your fit…
      </div>
    )
  }

  if (state === "error") return null

  if (state === "no-fit-data") return null

  if (state === "signed-out" || state === "no-profile") {
    return (
      <Link
        href={state === "signed-out" ? "/auth/sign-in?next=/account/fit-passport" : "/account/fit-passport"}
        className="group flex items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4 transition-colors hover:border-primary/50"
      >
        <span className="flex items-start gap-3">
          <Ruler className="mt-0.5 size-5 text-primary" />
          <span>
            <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <Sparkles className="size-3.5 text-primary" />
              Will this fit you?
            </span>
            <span className="mt-0.5 block text-xs text-muted-foreground">
              {state === "signed-out"
                ? "Sign in and create your free Fit Passport for a size recommendation."
                : "Create your free Fit Passport — six measurements, stored as an on-device-derived vector. Raw numbers never leave your browser."}
            </span>
          </span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
      </Link>
    )
  }

  if (!data) return null
  const results = data.results ?? []
  const best = data.recommendedSize
  const confidenceColor = data.confidence === "high" ? "text-chart-3" : data.confidence === "medium" ? "text-chart-4" : "text-muted-foreground"
  const recommended = results.find((r) => r.size === best)

  return (
    <div className="rounded-xl border border-primary/30 bg-primary/5 p-4" data-testid="fit-score-panel">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Ruler className="size-5 text-primary" />
          <div>
            <p className="text-sm font-semibold text-foreground">
              {best ? <>Your best size: <span className="text-primary">{best}</span></> : "No confident size in this garment"}
            </p>
            <p className={cn("text-xs font-medium capitalize", confidenceColor)}>Fit confidence: {data.confidence}</p>
          </div>
        </div>
        <Link href="/account/fit-passport" className="text-xs font-medium text-muted-foreground hover:text-foreground hover:underline">
          Manage Fit Passport
        </Link>
      </div>

      {recommended && recommended.notes.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {recommended.notes.slice(0, 3).map((n) => (
            <li key={n} className="rounded-full bg-background px-2.5 py-1 text-[11px] font-medium text-muted-foreground ring-1 ring-border">{n}</li>
          ))}
        </ul>
      )}

      <div className="mt-3 flex flex-col gap-1.5">
        {results.map((r) => (
          <div key={r.size} className="flex items-center gap-2">
            <span className={cn("w-7 text-xs font-semibold", r.size === best ? "text-primary" : "text-muted-foreground")}>{r.size}</span>
            <Progress value={r.score} className={cn("h-1.5", r.size === best ? "[&>div]:bg-primary" : undefined)} aria-label={`${r.size} fit score ${r.score}%`} />
            <span className="w-9 text-right text-[11px] tabular-nums text-muted-foreground">{r.score}%</span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[10px] leading-snug text-muted-foreground/80">
        Estimate from your consented Fit Passport{data.summary ? `: ${data.summary.split(";").pop()?.trim()}` : ""}. Fit is personal — exchanges are free with the Fit Guarantee.
      </p>
    </div>
  )
}
