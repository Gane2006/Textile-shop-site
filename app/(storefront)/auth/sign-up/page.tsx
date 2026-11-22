import type { Metadata } from "next"
import { SignUpForm } from "./sign-up-form"

export const metadata: Metadata = { title: "Create Account", robots: { index: false } }

export default function SignUpPage() {
  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-16">
      <h1 className="text-2xl font-bold text-foreground">Create your account</h1>
      <p className="mt-1 text-sm text-muted-foreground">Orders, wishlist, saved-for-later and your Fit Passport — all in one place.</p>
      <SignUpForm />
    </div>
  )
}
