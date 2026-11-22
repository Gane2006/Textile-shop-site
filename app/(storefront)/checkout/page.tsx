import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { getCartSnapshot } from "@/lib/cart"
import { getSessionCustomer } from "@/lib/auth"
import { db } from "@/lib/db"
import { SHIPPING_METHODS } from "@/lib/shipping"
import { CheckoutView } from "./checkout-view"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "Checkout", robots: { index: false } }

export default async function CheckoutPage() {
  const snapshot = await getCartSnapshot("standard")
  if (snapshot.items.length === 0) redirect("/cart")

  const session = await getSessionCustomer()
  const addresses = session
    ? await db.address.findMany({ where: { customerId: session.id }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] })
    : []

  return (
    <CheckoutView
      snapshot={snapshot}
      customer={session ? { id: session.id, email: session.email, name: session.name } : null}
      addresses={addresses.map((a) => ({
        id: a.id,
        label: a.label,
        name: a.name,
        street: a.street,
        city: a.city,
        state: a.state,
        zip: a.zip,
        country: a.country,
        phone: a.phone ?? "",
        isDefault: a.isDefault,
      }))}
      shippingMethods={SHIPPING_METHODS.map((m) => ({ id: m.id, name: m.name, estimate: m.estimate, priceCents: m.priceCents }))}
    />
  )
}
