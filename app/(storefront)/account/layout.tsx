import type { Metadata } from "next"
import { requireCustomer } from "@/lib/auth"
import { redirect } from "next/navigation"
import { AuthError } from "@/lib/auth"
import { AccountNav } from "./account-nav"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "My Account", robots: { index: false } }

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  let customer
  try {
    customer = await requireCustomer()
  } catch (error) {
    if (error instanceof AuthError) redirect("/auth/sign-in?next=/account")
    throw error
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 animate-fade-in">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Hi, {customer.name.split(" ")[0]}</h1>
          <p className="text-sm text-muted-foreground">{customer.email}{!customer.emailVerifiedAt && (
            <span className="ml-2 rounded-full bg-chart-4/10 px-2 py-0.5 text-[10px] font-medium text-chart-4">unverified email</span>
          )}</p>
        </div>
      </div>
      <div className="flex flex-col gap-8 md:flex-row">
        <AccountNav role={customer.role} />
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  )
}
