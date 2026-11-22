"use client"

import { useState } from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Loader2, Check } from "lucide-react"
import { apiFetch, ApiError } from "@/lib/client-api"

export function NewsletterForm() {
  const [email, setEmail] = useState("")
  const [status, setStatus] = useState<"idle" | "loading" | "done">("idle")
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!email.trim()) return
    setStatus("loading")
    setError(null)
    try {
      await apiFetch("/api/newsletter", { method: "POST", body: { email: email.trim() } })
      setStatus("done")
    } catch (err) {
      setStatus("idle")
      setError(err instanceof ApiError ? err.message : "Could not subscribe. Please try again.")
    }
  }

  if (status === "done") {
    return (
      <p className="mt-4 flex items-center gap-2 rounded-lg bg-chart-3/10 px-3 py-2 text-sm font-medium text-chart-3" role="status">
        <Check className="size-4" /> Welcome aboard — check your inbox for 10% off.
      </p>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4">
      <div className="flex gap-2">
        <Input
          type="email"
          placeholder="you@example.com"
          className="h-9 flex-1"
          aria-label="Email address for newsletter"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={status === "loading"}
        />
        <Button type="submit" size="sm" className="h-9 shrink-0" disabled={status === "loading"}>
          {status === "loading" ? <Loader2 className="size-4 animate-spin" /> : "Subscribe"}
        </Button>
      </div>
      {error && <p className="mt-2 text-xs text-destructive" role="alert">{error}</p>}
    </form>
  )
}
