import type { Metadata } from "next"
import { ResetPasswordForm } from "./reset-password-form"

export const metadata: Metadata = { title: "Reset Password", robots: { index: false } }

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams
  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-16">
      <h1 className="text-2xl font-bold text-foreground">Choose a new password</h1>
      <p className="mt-1 text-sm text-muted-foreground">Your new password signs you out on all devices.</p>
      <ResetPasswordForm token={token} />
    </div>
  )
}
