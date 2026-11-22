import { requireCustomer } from "@/lib/auth"
import { redirect } from "next/navigation"
import { AuthError } from "@/lib/auth"
import { db } from "@/lib/db"
import { ProfileManager } from "./profile-manager"

export const dynamic = "force-dynamic"

export default async function ProfilePage() {
  let customer
  try {
    customer = await requireCustomer()
  } catch (error) {
    if (error instanceof AuthError) redirect("/auth/sign-in?next=/account/profile")
    throw error
  }
  const extra = await db.customer.findUnique({
    where: { id: customer.id },
    select: { phone: true, marketingOptIn: true },
  })

  return (
    <div>
      <h2 className="text-lg font-semibold text-foreground">Profile & data</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">Manage your details, export everything we hold about you, or delete your account entirely.</p>
      <ProfileManager
        initialName={customer.name}
        initialPhone={extra?.phone ?? ""}
        initialMarketingOptIn={extra?.marketingOptIn ?? false}
      />
    </div>
  )
}
