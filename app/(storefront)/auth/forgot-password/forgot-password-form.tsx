"use client"

import { useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { Loader2, MailCheck } from "lucide-react"
import { apiFetch, ApiError } from "@/lib/client-api"

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("")
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      await apiFetch("/api/auth/forgot-password", { method: "POST", body: { email } })
      setDone(true)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not send the reset email. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  if (done) {
    return (
      <Card className="mt-6">
        <CardContent className="flex flex-col items-center gap-3 pt-6 text-center">
          <MailCheck className="size-10 text-primary" />
          <p className="text-sm text-foreground">If an account exists for <strong>{email}</strong>, a reset link is on its way. The link expires in 1 hour.</p>
          <Link href="/auth/sign-in" className="text-sm font-medium text-foreground hover:underline">Back to sign in</Link>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="mt-6">
      <CardContent className="pt-6">
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="email" className="text-sm font-medium text-foreground">Email</label>
            <Input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={loading} />
          </div>
          {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
          <Button type="submit" disabled={loading} className="h-11">
            {loading ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
            Send Reset Link
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
