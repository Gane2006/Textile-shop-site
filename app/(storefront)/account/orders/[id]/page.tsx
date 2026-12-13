import Link from "next/link"
import Image from "next/image"
import { notFound, redirect } from "next/navigation"
import { getSessionCustomer } from "@/lib/auth"
import { db } from "@/lib/db"
import { formatInr } from "@/lib/money"
import { trackingCarrier } from "@/lib/order-tracking"
import { ArrowRight, CheckCircle2, Circle, Truck, ShieldCheck, PackageCheck, RotateCcw } from "lucide-react"

export const dynamic = "force-dynamic"

const TIMELINE = [
  { key: "pending", label: "Order placed" },
  { key: "processing", label: "Preparing your order" },
  { key: "shipped", label: "Shipped" },
  { key: "delivered", label: "Delivered" },
] as const

const STATUS_RANK: Record<string, number> = { pending: 0, processing: 1, shipped: 2, delivered: 3, cancelled: -1, refunded: -1 }

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const customer = await getSessionCustomer()
  if (!customer) redirect(`/auth/sign-in?next=/account/orders/${id}`)

  const order = await db.order.findFirst({
    where: { id, customerId: customer.id },
    include: {
      items: true,
      returnRequests: { orderBy: { createdAt: "desc" } },
    },
  })
  if (!order) notFound()

  const rank = STATUS_RANK[order.status] ?? 0
  const cancelled = order.status === "cancelled" || order.status === "refunded"
  const address = order.shippingAddress as unknown as { name: string; street: string; city: string; state: string; zip: string; country: string }
  const canRequestReturn = order.paymentStatus === "paid" && ["processing", "shipped", "delivered"].includes(order.status)
  const carrier = trackingCarrier(order.trackingNumber)

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-border bg-card p-6">
        <div>
          <p className="text-xs text-muted-foreground">{new Date(order.createdAt).toLocaleString("en-US", { dateStyle: "long", timeStyle: "short" })}</p>
          <h2 className="mt-1 text-xl font-bold text-foreground">{order.orderNumber}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-muted px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{order.status}</span>
            {order.fitGuarantee && (
              <span className="flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-primary">
                <ShieldCheck className="size-3" /> Fit Guarantee
              </span>
            )}
            {order.trackingNumber && (
              <span className="flex items-center gap-1 rounded-full bg-muted px-3 py-1 text-[10px] font-medium text-foreground"><Truck className="size-3" /> {order.trackingNumber}</span>
            )}
          </div>
        </div>
        {canRequestReturn && (
          <Link
            href={`/account/orders/${order.id}/return`}
            className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted"
          >
            <RotateCcw className="size-3.5" />
            Return / Exchange
          </Link>
        )}
      </div>

      {/* Timeline */}
      {!cancelled && (
        <ol className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-5">
          {TIMELINE.map((step, i) => {
            const done = rank >= i
            const current = rank === i
            return (
              <li key={step.key} className="flex flex-1 flex-col items-center gap-1.5 text-center">
                {done ? (
                  <CheckCircle2 className={`size-6 ${current ? "text-primary" : "text-chart-3"}`} />
                ) : (
                  <Circle className="size-6 text-muted-foreground/40" />
                )}
                <span className={`text-[10px] font-medium sm:text-xs ${done ? "text-foreground" : "text-muted-foreground"}`}>{step.label}</span>
              </li>
            )
          })}
        </ol>
      )}
      {cancelled && (
        <p className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">This order was {order.status}. If you were charged, a refund has been (or will be) issued to your original payment method.</p>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Items */}
        <div className="lg:col-span-3">
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <ul className="divide-y divide-border">
              {order.items.map((item) => (
                <li key={item.id} className="flex items-center gap-4 p-4">
                  <div className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-muted">
                    <Image src={item.image} alt={item.name} fill className="object-cover" sizes="64px" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">{item.name}</p>
                    <p className="text-xs text-muted-foreground">{item.variantLabel ? `Size/color: ${item.variantLabel} · ` : ""}Qty {item.quantity}</p>
                  </div>
                  <span className="text-sm font-medium text-foreground">{formatInr(item.unitPriceCents * item.quantity)}</span>
                </li>
              ))}
            </ul>
            <div className="border-t border-border p-4 text-sm">
              <div className="flex justify-between text-muted-foreground"><span>Subtotal</span><span>{formatInr(order.subtotalCents)}</span></div>
              {order.discountCents > 0 && <div className="flex justify-between text-chart-3"><span>Discounts</span><span>−{formatInr(order.discountCents)}</span></div>}
              <div className="flex justify-between text-muted-foreground"><span>Shipping ({order.shippingMethod})</span><span>{order.shippingCents === 0 ? "Free" : formatInr(order.shippingCents)}</span></div>
              <div className="flex justify-between text-muted-foreground"><span>Tax</span><span>{formatInr(order.taxCents)}</span></div>
              <div className="mt-2 flex justify-between border-t border-border pt-2 text-base font-bold text-foreground"><span>Total</span><span>{formatInr(order.totalCents)}</span></div>
            </div>
          </div>
        </div>

        {/* Right column: address + RMAs */}
        <div className="flex flex-col gap-4 lg:col-span-2">
          <div className="rounded-xl border border-border bg-card p-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground"><Truck className="size-4" /> Delivery to</h3>
            <address className="mt-2 text-sm not-italic leading-relaxed text-muted-foreground">
              <span className="font-medium text-foreground">{address.name}</span><br />
              {address.street}<br />
              {address.city}, {address.state} {address.zip}<br />
              {address.country}
            </address>
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground"><Truck className="size-4" /> Tracking</h3>
            {order.trackingNumber ? (
              <>
                <p className="mt-2 text-sm font-medium text-foreground">{carrier ? `${carrier} · ` : ""}{order.trackingNumber}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Last updated {new Date(order.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                </p>
              </>
            ) : (
              <p className="mt-2 text-xs text-muted-foreground">
                Tracking is added here as soon as your parcel leaves our studio. You&apos;ll also receive it by email.
              </p>
            )}
            <Link
              href={`/track-order?order=${encodeURIComponent(order.orderNumber)}`}
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
            >
              Open tracking page <ArrowRight className="size-3" aria-hidden="true" />
            </Link>
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground"><PackageCheck className="size-4" /> Returns & exchanges</h3>
            {order.returnRequests.length === 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">None. Eligible for 30 days after delivery. Fit Guarantee orders get a free first size exchange.</p>
            ) : (
              <ul className="mt-2 flex flex-col gap-2">
                {order.returnRequests.map((rma) => (
                  <li key={rma.id} className="rounded-lg bg-muted/40 p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">{rma.rmaCode}</span>
                      <span className="rounded-full bg-background px-2 py-0.5 font-medium uppercase text-muted-foreground ring-1 ring-border">{rma.status.replace("_", " ")}</span>
                    </div>
                    <p className="mt-1 capitalize text-muted-foreground">{rma.type} · {rma.reason.replace("-", " ")}{rma.refundCents > 0 ? ` · ${formatInr(rma.refundCents)}` : ""}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
