"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Loader2, MailCheck, AlertCircle } from "lucide-react"
import { apiFetch, ApiError } from "@/lib/client-api"

export function VerifyEmailClient({ token }: { token: string }) {
  const [state, setState] = useState<"verifying" | "done" | "error">(token ? "verifying" : "error")
  const [message, setMessage] = useState(token ? "" : "This verification link is missing its token.")

  useEffect(() => {
    if (!token) return
    apiFetch("/api/auth/verify-email", { method: "POST", body: { token } })
      .then(() => setState("done"))
      .catch((err) => {
        setState("error")
        setMessage(err instanceof ApiError ? err.message : "This verification link is invalid or has expired.")
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  if (state === "verifying") {
    return (
      <>
        <Loader2 className="size-10 animate-spin text-primary" />
        <h1 className="mt-4 text-xl font-bold text-foreground">Verifying your email…</h1>
      </>
    )
  }
  if (state === "done") {
    return (
      <>
        <MailCheck className="size-12 text-chart-3" />
        <h1 className="mt-4 text-xl font-bold text-foreground">Email verified</h1>
        <p className="mt-1 text-sm text-muted-foreground">Your account is fully activated.</p>
        <Link href="/account" className="mt-6 inline-flex h-11 items-center rounded-md bg-primary px-6 text-sm font-medium text-primary-foreground">Go to your account</Link>
      </>
    )
  }
  return (
    <>
      <AlertCircle className="size-12 text-destructive" />
      <h1 className="mt-4 text-xl font-bold text-foreground">Couldn&apos;t verify</h1>
      <p className="mt-1 text-sm text-muted-foreground">{message}</p>
      <Link href="/account" className="mt-6 inline-flex h-11 items-center rounded-md border border-border px-6 text-sm font-medium text-foreground">Go to your account</Link>
    </>
  )
}
