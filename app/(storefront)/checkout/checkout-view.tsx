"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Separator } from "@/components/ui/separator"
import { Loader2, Lock, ShieldCheck, Truck, AlertCircle, LogIn } from "lucide-react"
import { useCart } from "@/context/cart-context"
import { useCurrency } from "@/components/currency-provider"
import { apiFetch, ApiError } from "@/lib/client-api"
import { OrderSummary } from "@/components/storefront/order-summary"
import type { CartSnapshot } from "@/lib/cart"

interface SavedAddress {
  id: string
  label: string
  name: string
  street: string
  city: string
  state: string
  zip: string
  country: string
  phone: string
  isDefault: boolean
}
interface ShippingMethod {
  id: string
  name: string
  estimate: string
  priceCents: number
}

const FREE_SHIPPING_THRESHOLD = 10_000

export function CheckoutView({
  snapshot,
  customer,
  addresses,
  shippingMethods,
}: {
  snapshot: CartSnapshot
  customer: { id: string; email: string; name: string } | null
  addresses: SavedAddress[]
  shippingMethods: ShippingMethod[]
}) {
  const { formatUsdCents } = useCurrency()
  const { items, refresh } = useCart()

  const defaultAddress = addresses.find((a) => a.isDefault) ?? addresses[0]
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(defaultAddress?.id ?? null)
  const [email, setEmail] = useState(customer?.email ?? "")
  const [form, setForm] = useState({
    name: customer?.name ?? "",
    street: "",
    city: "",
    state: "",
    zip: "",
    country: "US",
    phone: "",
  })
  const [shippingMethod, setShippingMethod] = useState<"standard" | "express">("standard")
  const [fitGuarantee, setFitGuarantee] = useState(false)
  const [marketingOptIn, setMarketingOptIn] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const usingSavedAddress = selectedAddressId !== null
  const address = usingSavedAddress ? addresses.find((a) => a.id === selectedAddressId)! : null

  const shippingCents = useMemo(() => {
    if (shippingMethod === "express") return shippingMethods.find((m) => m.id === "express")?.priceCents ?? 1299
    if (snapshot.freeShippingApplied) return 0
    if (snapshot.discountedSubtotalCents >= FREE_SHIPPING_THRESHOLD) return 0
    return shippingMethods.find((m) => m.id === "standard")?.priceCents ?? 599
  }, [shippingMethod, snapshot.freeShippingApplied, snapshot.discountedSubtotalCents, shippingMethods])

  // Tax preview — the server recomputes with the real address at submit time.
  const taxRatePreview = form.country === "US" ? 0.08 : form.country === "IN" ? 0.18 : form.country === "GB" ? 0.2 : 0.08
  const taxCentsPreview = Math.round(snapshot.discountedSubtotalCents * taxRatePreview)
  const totalPreview = snapshot.discountedSubtotalCents + shippingCents + taxCentsPreview

  function field(key: keyof typeof form) {
    return {
      value: address ? (address as unknown as Record<string, string>)[key] ?? "" : form[key],
      onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
        setSelectedAddressId(null)
        setForm((f) => ({ ...f, [key]: e.target.value }))
      },
      disabled: submitting,
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    const shippingAddress = address
      ? { name: address.name, street: address.street, city: address.city, state: address.state, zip: address.zip, country: address.country, phone: address.phone || undefined }
      : { name: form.name.trim(), street: form.street.trim(), city: form.city.trim(), state: form.state.trim(), zip: form.zip.trim(), country: form.country.trim().toUpperCase(), phone: form.phone.trim() || undefined }
    try {
      const res = await apiFetch<{ url?: string; dev?: boolean; orderNumber?: string }>(
        "/api/checkout",
        {
          method: "POST",
          body: {
            email: customer?.email ?? email.trim(),
            shippingAddress,
            billingSameAsShipping: true,
            shippingMethod,
            currency: "USD",
            fitGuarantee,
            marketingOptIn,
          },
        },
      )
      if (res.url) {
        window.location.href = res.url
        return
      }
      if (res.dev && res.orderNumber) {
        await refresh()
        window.location.href = `/checkout/success?order=${encodeURIComponent(res.orderNumber)}`
        return
      }
      setError("Checkout is unavailable right now.")
      setSubmitting(false)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not start checkout. Please try again.")
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 animate-fade-in">
      <h1 className="text-2xl font-bold text-foreground md:text-3xl">Checkout</h1>
      {!customer && (
        <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
          <LogIn className="size-4" />
          Checking out as guest — <Link href="/auth/sign-in?next=/checkout" className="font-medium text-foreground hover:underline">sign in</Link> to use saved addresses and track your order.
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-8 lg:flex-row">
        <div className="flex-1 space-y-6 lg:max-w-[60%]">
          {/* Saved addresses */}
          {addresses.length > 0 && (
            <Card>
              <CardContent className="pt-6">
                <h2 className="text-sm font-semibold text-foreground">Saved addresses</h2>
                <div className="mt-3 flex flex-col gap-2">
                  {addresses.map((a) => (
                    <label
                      key={a.id}
                      className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors ${selectedAddressId === a.id ? "border-primary bg-primary/5" : "border-border hover:border-foreground/20"}`}
                    >
                      <input type="radio" name="savedAddress" className="mt-1" checked={selectedAddressId === a.id} onChange={() => setSelectedAddressId(a.id)} />
                      <span className="text-sm text-foreground">
                        <span className="font-medium">{a.label} — {a.name}</span>
                        <span className="block text-muted-foreground">{a.street}, {a.city}, {a.state} {a.zip}, {a.country}</span>
                      </span>
                    </label>
                  ))}
                  <label
                    className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm transition-colors ${selectedAddressId === null ? "border-primary bg-primary/5" : "border-border hover:border-foreground/20"}`}
                  >
                    <input type="radio" name="savedAddress" className="mt-0.5" checked={selectedAddressId === null} onChange={() => setSelectedAddressId(null)} />
                    Use a different address
                  </label>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Contact + address form */}
          <Card>
            <CardContent className="pt-6">
              <h2 className="text-sm font-semibold text-foreground">Contact & delivery</h2>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5 sm:col-span-2">
                  <label htmlFor="email" className="text-xs font-medium text-muted-foreground">Email for order updates</label>
                  <Input id="email" type="email" required value={customer?.email ?? email} onChange={(e) => setEmail(e.target.value)} disabled={!!customer || submitting} autoComplete="email" />
                </div>
                <div className="flex flex-col gap-1.5 sm:col-span-2">
                  <label htmlFor="name" className="text-xs font-medium text-muted-foreground">Full name</label>
                  <Input id="name" required autoComplete="name" {...field("name")} />
                </div>
                <div className="flex flex-col gap-1.5 sm:col-span-2">
                  <label htmlFor="street" className="text-xs font-medium text-muted-foreground">Street address</label>
                  <Input id="street" required autoComplete="street-address" {...field("street")} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="city" className="text-xs font-medium text-muted-foreground">City</label>
                  <Input id="city" required autoComplete="address-level2" {...field("city")} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="state" className="text-xs font-medium text-muted-foreground">State / region</label>
                  <Input id="state" required autoComplete="address-level1" {...field("state")} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="zip" className="text-xs font-medium text-muted-foreground">ZIP / postal code</label>
                  <Input id="zip" required autoComplete="postal-code" {...field("zip")} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="country" className="text-xs font-medium text-muted-foreground">Country (2-letter)</label>
                  <Input id="country" required autoComplete="country" maxLength={2} {...field("country")} />
                </div>
                <div className="flex flex-col gap-1.5 sm:col-span-2">
                  <label htmlFor="phone" className="text-xs font-medium text-muted-foreground">Phone (optional, for delivery issues)</label>
                  <Input id="phone" type="tel" autoComplete="tel" {...field("phone")} />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Shipping method */}
          <Card>
            <CardContent className="pt-6">
              <h2 className="text-sm font-semibold text-foreground">Delivery speed</h2>
              <div className="mt-3 flex flex-col gap-2">
                {shippingMethods.map((m) => {
                  const price = m.id === "express" ? m.priceCents : (snapshot.freeShippingApplied || snapshot.discountedSubtotalCents >= FREE_SHIPPING_THRESHOLD ? 0 : m.priceCents)
                  return (
                    <label
                      key={m.id}
                      className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border p-3 text-sm transition-colors ${shippingMethod === m.id ? "border-primary bg-primary/5" : "border-border hover:border-foreground/20"}`}
                    >
                      <span className="flex items-center gap-3">
                        <input type="radio" name="shippingMethod" checked={shippingMethod === m.id} onChange={() => setShippingMethod(m.id as "standard" | "express")} />
                        <Truck className="size-4 text-muted-foreground" />
                        <span>
                          <span className="font-medium text-foreground">{m.name}</span>
                          <span className="block text-xs text-muted-foreground">{m.estimate}</span>
                        </span>
                      </span>
                      <span className="font-medium text-foreground">{price === 0 ? "Free" : formatUsdCents(price)}</span>
                    </label>
                  )
                })}
              </div>
            </CardContent>
          </Card>

          {/* Fit Guarantee */}
          <Card>
            <CardContent className="pt-6">
              <label className="flex cursor-pointer items-start gap-3">
                <Checkbox checked={fitGuarantee} onCheckedChange={(v) => setFitGuarantee(v === true)} className="mt-0.5" />
                <span>
                  <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <ShieldCheck className="size-4 text-primary" />
                    Fit Guarantee — free first size exchange
                  </span>
                  <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                    If it doesn&apos;t fit, your first size exchange ships free both ways. We reserve the replacement size when you request it. Exclusions: final-sale and footwear.
                  </span>
                </span>
              </label>
              <label className="mt-4 flex cursor-pointer items-start gap-3">
                <Checkbox checked={marketingOptIn} onCheckedChange={(v) => setMarketingOptIn(v === true)} className="mt-0.5" />
                <span className="text-xs text-muted-foreground">Email me about new arrivals and restocks (unsubscribe any time).</span>
              </label>
            </CardContent>
          </Card>
        </div>

        {/* Summary + pay */}
        <aside className="lg:w-[40%]">
          <div className="flex flex-col gap-4 lg:sticky lg:top-20">
            <Card>
              <CardContent className="pt-6">
                <h2 className="text-sm font-semibold text-foreground">Order summary</h2>
                <div className="mt-3 flex flex-col divide-y divide-border">
                  {items.map((item) => (
                    <div key={item.lineId} className="flex items-center gap-3 py-2.5">
                      <div className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-muted">
                        <Image src={item.image} alt={item.name} fill className="object-cover" sizes="56px" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-1 text-sm font-medium text-foreground">{item.name}</p>
                        <p className="text-xs text-muted-foreground">Qty {item.quantity}{item.selectedVariants.length > 0 ? ` · ${item.variantLabel}` : ""}</p>
                      </div>
                      <span className="text-sm font-medium text-foreground">{formatUsdCents(item.lineTotalCents)}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <OrderSummary
              subtotalCents={snapshot.subtotalCents}
              shippingCents={shippingCents}
              taxCents={taxCentsPreview}
              totalCents={totalPreview}
              discountCents={snapshot.totalDiscountCents}
              taxLabel="Est. tax (final at payment)"
            />

            {error && (
              <p className="flex items-start gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
                <AlertCircle className="mt-0.5 size-4 shrink-0" /> {error}
              </p>
            )}

            <Button type="submit" size="lg" className="h-12 rounded-full text-base" disabled={submitting}>
              {submitting ? <Loader2 className="mr-2 size-5 animate-spin" /> : <Lock className="mr-2 size-4" />}
              {submitting ? "Processing…" : `Pay ${formatUsdCents(totalPreview)}`}
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              Payments are processed by Stripe. We never see or store your card details.
              <br />Tax and shipping are re-computed on the server from your address before payment.
            </p>
          </div>
        </aside>
      </form>
    </div>
  )
}
