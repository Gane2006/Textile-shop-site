import type { Metadata } from "next"
import { Suspense } from "react"
import { SignInForm } from "./sign-in-form"

export const metadata: Metadata = { title: "Sign In", robots: { index: false } }

export default function SignInPage() {
  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-16">
      <h1 className="text-2xl font-bold text-foreground">Welcome back</h1>
      <p className="mt-1 text-sm text-muted-foreground">Sign in to see your orders, wishlist and Fit Passport.</p>
      <Suspense>
        <SignInForm />
      </Suspense>
    </div>
  )
}
