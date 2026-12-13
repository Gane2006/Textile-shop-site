import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import {
  ArrowRight,
  Check,
  CircleAlert,
  Hash,
  Mail,
  MapPin,
  Package,
  Search,
  ShieldCheck,
  Truck,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { db } from "@/lib/db"
import { getSessionCustomer } from "@/lib/auth"
import { formatInr } from "@/lib/money"
import {
  ORDER_TIMELINE,
  isOrderClosed,
  maskEmail,
  orderStatusLabel,
  orderStatusRank,
  trackingCarrier,
} from "@/lib/order-tracking"
import { cn } from "@/lib/utils"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Track Your Order",
  description: "Track your Lakshimi Textiles order using your order number and email address.",
  robots: { index: false },
}

const STATUS_TONE: Record<string, string> = {
  pending: "bg-muted text-muted-foreground",
  processing: "bg-chart-4/10 text-chart-4",
  shipped: "bg-primary/10 text-primary",
  delivered: "bg-chart-3/10 text-chart-3",
  cancelled: "bg-destructive/10 text-destructive",
  refunded: "bg-destructive/10 text-destructive",
}

interface TrackOrderPageProps {
  searchParams: Promise<{ order?: string; email?: string }>
}

export default async function TrackOrderPage({ searchParams }: TrackOrderPageProps) {
  const { order: orderQuery, email: emailQuery } = await searchParams
  const orderNumber = typeof orderQuery === "string" ? orderQuery.trim().toUpperCase() : ""
  const email = typeof emailQuery === "string" ? emailQuery.trim().toLowerCase() : ""
  const session = await getSessionCustomer()

  let order = null
  if (orderNumber && (email || session)) {
    order = await db.order.findFirst({
      where: {
        orderNumber,
        ...(email ? { email } : { customerId: session!.id }),
      },
      include: { items: true },
    })
  }

  const missingOrderNumber = Boolean(email && !orderNumber)
  const missingEmail = Boolean(orderNumber && !email && !session)
  const lookupError = Boolean(orderNumber && (email || session) && !order)
  const hasLookup = Boolean(orderNumber || email)
  const rank = order ? orderStatusRank(order.status) : 0
  const closed = order ? isOrderClosed(order.status) : false
  const carrier = order ? trackingCarrier(order.trackingNumber) : null
  const address = (order?.shippingAddress ?? {}) as Record<string, string>
  const destination = [address.city, address.state, address.country].filter(Boolean).join(", ")

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <section className="overflow-hidden rounded-3xl border border-border bg-card">
        <div className="relative overflow-hidden bg-foreground px-6 py-8 text-background sm:px-10 sm:py-10">
          <div className="absolute -right-8 -top-10 size-40 rounded-full bg-primary/20 blur-3xl" aria-hidden="true" />
          <p className="text-xs font-medium uppercase tracking-[0.22em] text-background/60">Order tracking</p>
          <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight sm:text-4xl">Where is my order?</h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-background/70">
            Enter the order number from your confirmation email and the email address used at checkout. No account needed.
          </p>
        </div>

        <form method="get" className="grid gap-4 p-6 sm:p-8 md:grid-cols-[1.15fr_1.35fr_auto] md:items-end">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="order" className="text-sm font-medium text-foreground">
              Order number
            </label>
            <div className="relative">
              <Hash className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                id="order"
                name="order"
                defaultValue={orderNumber}
                placeholder="EM-2026-000123"
                className="h-11 pl-9 uppercase"
                autoComplete="off"
                spellCheck={false}
                aria-invalid={lookupError || missingOrderNumber || undefined}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="email" className="text-sm font-medium text-foreground">
              Email address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                id="email"
                name="email"
                type="email"
                defaultValue={email}
                placeholder="you@example.com"
                className="h-11 pl-9"
                autoComplete="email"
                aria-invalid={lookupError || missingEmail || undefined}
              />
            </div>
          </div>

          <Button type="submit" className="h-11 rounded-full px-6">
            <Search className="mr-2 size-4" aria-hidden="true" />
            Track order
          </Button>
        </form>
      </section>

      {hasLookup && (missingOrderNumber || missingEmail) && (
        <div className="mt-6 flex items-start gap-3 rounded-xl border border-chart-4/30 bg-chart-4/5 p-4 text-sm" role="alert">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-chart-4" aria-hidden="true" />
          <p className="text-muted-foreground">
            {missingOrderNumber
              ? "Enter your order number as well as the email used at checkout."
              : "Enter the email used at checkout, or sign in to track an order from your account."}
          </p>
        </div>
      )}

      {lookupError && (
        <div className="mt-6 flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm" role="alert">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
          <div>
            <p className="font-medium text-foreground">We couldn&apos;t find that order.</p>
            <p className="mt-0.5 text-muted-foreground">
              Check the order number and email. It can take a few minutes for a brand-new order to appear.
            </p>
          </div>
        </div>
      )}

      {order && (
        <div className="mt-6 flex flex-col gap-6">
          <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">Order</p>
                <h2 className="mt-1 text-xl font-bold text-foreground">{order.orderNumber}</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Placed {new Date(order.createdAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })} · Updated{" "}
                  {new Date(order.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                </p>
              </div>
              <div className="flex flex-col items-start gap-2 sm:items-end">
                <span className={cn("rounded-full px-3 py-1 text-[10px] font-semibold uppercase tracking-wide", STATUS_TONE[order.status] ?? STATUS_TONE.pending)}>
                  {orderStatusLabel(order.status)}
                </span>
                <p className="text-sm font-semibold text-foreground">{formatInr(order.totalCents)}</p>
              </div>
            </div>

            <div className="mt-5 grid gap-3 rounded-xl bg-muted/40 p-4 sm:grid-cols-3">
              <div className="flex items-start gap-2.5">
                <Truck className="mt-0.5 size-4 text-primary" aria-hidden="true" />
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Tracking</p>
                  <p className="mt-0.5 text-xs font-medium text-foreground">
                    {order.trackingNumber ? `${carrier ? `${carrier} · ` : ""}${order.trackingNumber}` : "Available once shipped"}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 size-4 text-primary" aria-hidden="true" />
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Destination</p>
                  <p className="mt-0.5 text-xs font-medium text-foreground">{destination || "Shipping address on file"}</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 size-4 text-primary" aria-hidden="true" />
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Confirmation</p>
                  <p className="mt-0.5 text-xs font-medium text-foreground">{maskEmail(order.email)}</p>
                </div>
              </div>
            </div>
          </section>

          {closed ? (
            <section className="rounded-2xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive">
              <p className="font-semibold">This order is {orderStatusLabel(order.status).toLowerCase()}.</p>
              <p className="mt-1 text-muted-foreground">
                If you were charged, a refund has been or will be issued to your original payment method. Contact us if you need help with this order.
              </p>
            </section>
          ) : (
            <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
              <h2 className="text-sm font-semibold text-foreground">Delivery progress</h2>
              <ol className="mt-5 grid gap-5 sm:grid-cols-4">
                {ORDER_TIMELINE.map((step, index) => {
                  const done = rank >= index
                  const current = rank === index
                  return (
                    <li key={step.key} className="flex gap-3 sm:flex-col sm:gap-2">
                      <span
                        className={cn(
                          "flex size-7 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold",
                          done ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-muted-foreground",
                        )}
                      >
                        {done ? <Check className="size-3.5" aria-hidden="true" /> : index + 1}
                      </span>
                      <div>
                        <p className={cn("text-xs font-semibold", done ? "text-foreground" : "text-muted-foreground")}>{step.label}</p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{step.description}</p>
                        {current && (
                          <span className="mt-1.5 inline-flex rounded-full bg-primary/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-primary">
                            Current status
                          </span>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ol>
            </section>
          )}

          <div className="grid gap-6 md:grid-cols-5">
            <section className="rounded-2xl border border-border bg-card md:col-span-3">
              <div className="flex items-center gap-2 border-b border-border px-4 py-3">
                <Package className="size-4 text-primary" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-foreground">Items in this order</h2>
              </div>
              <ul className="divide-y divide-border">
                {order.items.map((item) => (
                  <li key={item.id} className="flex items-center gap-4 p-4">
                    <div className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-muted">
                      <Image src={item.image} alt={item.name} fill className="object-cover" sizes="64px" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground">{item.name}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {item.variantLabel ? `${item.variantLabel} · ` : ""}Qty {item.quantity}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-medium text-foreground">
                      {formatInr(item.unitPriceCents * item.quantity)}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="space-y-1 border-t border-border p-4 text-xs">
                <div className="flex justify-between text-muted-foreground"><span>Subtotal</span><span>{formatInr(order.subtotalCents)}</span></div>
                {order.discountCents > 0 && (
                  <div className="flex justify-between text-chart-3"><span>Discounts</span><span>−{formatInr(order.discountCents)}</span></div>
                )}
                <div className="flex justify-between text-muted-foreground"><span>Shipping</span><span>{order.shippingCents === 0 ? "Free" : formatInr(order.shippingCents)}</span></div>
                <div className="flex justify-between text-muted-foreground"><span>Tax</span><span>{formatInr(order.taxCents)}</span></div>
                <div className="flex justify-between border-t border-border pt-2 text-sm font-bold text-foreground"><span>Total</span><span>{formatInr(order.totalCents)}</span></div>
              </div>
            </section>

            <aside className="flex flex-col gap-4 md:col-span-2">
              <div className="rounded-2xl border border-border bg-card p-5">
                <h2 className="text-sm font-semibold text-foreground">Need help?</h2>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  Include your order number when contacting us so we can find your parcel quickly.
                </p>
                <Link href="/contact" className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline">
                  Contact support <ArrowRight className="size-3" aria-hidden="true" />
                </Link>
              </div>
              <div className="rounded-2xl border border-border bg-card p-5">
                <h2 className="text-sm font-semibold text-foreground">Order options</h2>
                <div className="mt-3 flex flex-col gap-2">
                  <Button variant="outline" className="justify-between" render={<Link href="/account/orders" />}>
                    View order history
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Button>
                  <Button variant="ghost" className="justify-between" render={<Link href="/returns" />}>
                    Returns & exchanges
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </aside>
          </div>
        </div>
      )}

      {!hasLookup && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-border bg-card p-5">
            <Package className="size-5 text-primary" aria-hidden="true" />
            <h2 className="mt-3 text-sm font-semibold text-foreground">Right after checkout</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Your confirmation email includes the order number and a link back to this page. Processing usually takes 1 business day.
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-card p-5">
            <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
            <h2 className="mt-3 text-sm font-semibold text-foreground">Signed in already?</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Your full order history and saved details live in your account. Sign in to see everything in one place.
            </p>
            <Link href="/account/orders" className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline">
              Go to account <ArrowRight className="size-3" aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}
