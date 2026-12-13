"use client"

import { useState } from "react"
import { Bell, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { apiFetch, ApiError } from "@/lib/client-api"

interface NotifyMeFormProps {
  productId: string
  productName: string
}

export function NotifyMeForm({ productId, productName }: NotifyMeFormProps) {
  const [email, setEmail] = useState("")
  const [status, setStatus] = useState<"idle" | "submitting" | "done" | "error">("idle")
  const [message, setMessage] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setStatus("submitting")
    setMessage(null)
    try {
      const result = await apiFetch<{ ok: boolean; alreadyRegistered?: boolean }>("/api/notify", {
        body: { productId, email },
      })
      setStatus("done")
      setMessage(result.alreadyRegistered ? "You're already on the list — we'll email you." : null)
    } catch (error) {
      setStatus("error")
      setMessage(error instanceof ApiError ? error.message : "Something went wrong. Please try again.")
    }
  }

  return (
    <Card className="border-dashed">
      <CardContent className="pt-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-muted">
            <Bell className="size-6 text-muted-foreground" />
          </div>
          <div>
            <h3 className="font-semibold text-foreground">Out of Stock</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              We&apos;ll email you when {productName} is back.
            </p>
          </div>
          {status === "done" ? (
            <p className="text-sm font-medium text-primary" role="status">
              {message ?? "You're on the list — we'll email you when it's available."}
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="flex w-full max-w-sm gap-2">
              <Input
                type="email"
                placeholder="Enter your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                aria-label="Email for stock notification"
              />
              <Button type="submit" className="shrink-0" disabled={status === "submitting"}>
                {status === "submitting" ? <Loader2 className="size-4 animate-spin" /> : <Bell className="mr-2 size-4" />}
                Notify Me
              </Button>
            </form>
          )}
          {status === "error" && message && (
            <p className="text-sm text-destructive" role="alert">{message}</p>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
