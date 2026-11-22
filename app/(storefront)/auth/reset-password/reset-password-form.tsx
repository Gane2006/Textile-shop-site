"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { Loader2, AlertCircle } from "lucide-react"
import { toast } from "sonner"
import { apiFetch, ApiError } from "@/lib/client-api"

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter()
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!token) {
    return (
      <Card className="mt-6">
        <CardContent className="flex flex-col items-center gap-3 pt-6 text-center">
          <AlertCircle className="size-10 text-destructive" />
          <p className="text-sm text-foreground">This reset link is missing its token. Request a fresh link.</p>
          <Link href="/auth/forgot-password" className="text-sm font-medium text-foreground hover:underline">Forgot password</Link>
        </CardContent>
      </Card>
    )
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (password !== confirm) {
      setError("Passwords don't match.")
      return
    }
    setLoading(true)
    setError(null)
    try {
      await apiFetch("/api/auth/reset-password", { method: "POST", body: { token, password } })
      toast.success("Password updated", { description: "Sign in with your new password." })
      router.push("/auth/sign-in")
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not reset your password. The link may have expired.")
      setLoading(false)
    }
  }

  return (
    <Card className="mt-6">
      <CardContent className="pt-6">
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="password" className="text-sm font-medium text-foreground">New password</label>
            <Input id="password" type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} disabled={loading} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="confirm" className="text-sm font-medium text-foreground">Confirm new password</label>
            <Input id="confirm" type="password" required minLength={8} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} disabled={loading} />
          </div>
          {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
          <Button type="submit" disabled={loading} className="h-11">
            {loading ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
            Update Password
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
