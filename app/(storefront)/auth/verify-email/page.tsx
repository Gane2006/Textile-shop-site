import type { Metadata } from "next"
import { VerifyEmailClient } from "./verify-email-client"

export const metadata: Metadata = { title: "Verify Email", robots: { index: false } }

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-16 text-center">
      <VerifyEmailClient token={token} />
    </div>
  )
}
