import { requireCustomer } from "@/lib/auth"
import { redirect } from "next/navigation"
import { AuthError } from "@/lib/auth"
import { db } from "@/lib/db"
import { FitPassportManager } from "./fit-passport-manager"

export const dynamic = "force-dynamic"

export default async function FitPassportPage() {
  let customer
  try {
    customer = await requireCustomer()
  } catch (error) {
    if (error instanceof AuthError) redirect("/auth/sign-in?next=/account/fit-passport")
    throw error
  }
  const profile = await db.fitProfile.findUnique({
    where: { customerId: customer.id },
    select: { preferredFit: true, unit: true, updatedAt: true, consentAt: true },
  })

  return (
    <div>
      <h2 className="text-lg font-semibold text-foreground">Fit Passport</h2>
      <p className="mt-0.5 max-w-2xl text-sm text-muted-foreground">
        Your measurements are normalized <span className="font-medium text-foreground">on your device</span> into a
        6-number vector. We store only that vector — never your raw measurements — behind your explicit consent, and you
        can delete it at any time. It powers size recommendations on every product page.
      </p>
      <FitPassportManager
        exists={Boolean(profile)}
        initialPreferredFit={(profile?.preferredFit as "slim" | "true-to-size" | "relaxed") ?? "true-to-size"}
        initialUnit={(profile?.unit as "cm" | "in") ?? "cm"}
        updatedAt={profile?.updatedAt?.toISOString() ?? null}
        consentAt={profile?.consentAt?.toISOString() ?? null}
      />
    </div>
  )
}
