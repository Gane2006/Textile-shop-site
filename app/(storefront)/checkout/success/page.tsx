import type { Metadata } from "next"
import Link from "next/link"
import { CheckCircle2, Clock, AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { db } from "@/lib/db"
import { getSessionCustomer } from "@/lib/auth"
import { formatInr } from "@/lib/money"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "Order Confirmed", robots: { index: false } }

// Success landing after checkout. NEVER trusts query params for money: it
// reads the order from the DB. `session_id` ties us to the Stripe session;
// `order` is the dev-payments path. In both cases we only reveal details for
// orders we can attribute to this visitor (by session or by explicit order number).

export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string; order?: string }>
}) {
  const { session_id, order } = await searchParams
  const customer = await getSessionCustomer()

  const orderRow = session_id
    ? await db.order.findFirst({ where: { stripeCheckoutSessionId: session_id }, include: { items: true } })
    : order
      ? await db.order.findUnique({ where: { orderNumber: order }, include: { items: true } })
      : null

  if (!orderRow) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <AlertCircle className="mx-auto size-12 text-muted-foreground" />
        <h1 className="mt-4 text-xl font-bold text-foreground">We couldn&apos;t find that order</h1>
        <p className="mt-1 text-sm text-muted-foreground">The confirmation link may be incomplete. Check your account orders or email receipt.</p>
        <Button render={<Link href="/account/orders" />} className="mt-6">View my orders</Button>
      </div>
    )
  }

  const paid = orderRow.paymentStatus === "paid"
  const isOwnOrder = customer && orderRow.customerId === customer.id

  return (
    <div className="mx-auto max-w-2xl px-4 py-16 text-center animate-fade-in">
      {paid ? (
        <CheckCircle2 className="mx-auto size-16 text-chart-3" />
      ) : (
        <Clock className="mx-auto size-16 text-chart-4" />
      )}
      <h1 className="mt-4 text-2xl font-bold text-foreground">
        {paid ? "Thank you for your order!" : "Payment processing…"}
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Order <strong className="text-foreground">{orderRow.orderNumber}</strong>
        {paid ? " is confirmed. A receipt was sent to " : " is pending. If you completed payment, this page will update shortly — a receipt goes to "}
        <strong className="text-foreground">{orderRow.email}</strong>.
      </p>

      <div className="mt-8 rounded-2xl border border-border bg-card p-6 text-left">
        <h2 className="text-sm font-semibold text-foreground">Summary</h2>
        <ul className="mt-3 divide-y divide-border">
          {orderRow.items.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-4 py-2 text-sm">
              <span className="text-foreground">{item.quantity} × {item.name}{item.variantLabel ? <span className="text-muted-foreground"> · {item.variantLabel}</span> : null}</span>
              <span className="shrink-0 text-foreground">{formatInr(item.unitPriceCents * item.quantity)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-3 border-t border-border pt-3 text-sm">
          <div className="flex justify-between text-muted-foreground"><span>Subtotal</span><span>{formatInr(orderRow.subtotalCents)}</span></div>
          {orderRow.discountCents > 0 && <div className="flex justify-between text-chart-3"><span>Discounts</span><span>−{formatInr(orderRow.discountCents)}</span></div>}
          <div className="flex justify-between text-muted-foreground"><span>Shipping</span><span>{orderRow.shippingCents === 0 ? "Free" : formatInr(orderRow.shippingCents)}</span></div>
          <div className="flex justify-between text-muted-foreground"><span>Tax</span><span>{formatInr(orderRow.taxCents)}</span></div>
          <div className="mt-2 flex justify-between text-base font-bold text-foreground"><span>Total</span><span>{formatInr(orderRow.totalCents)}</span></div>
        </div>
        {orderRow.fitGuarantee && (
          <p className="mt-3 rounded-lg bg-primary/5 px-3 py-2 text-center text-xs font-medium text-primary">Fit Guarantee included — your first size exchange ships free.</p>
        )}
      </div>

      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button
          render={
            <Link
              href={`/track-order?order=${encodeURIComponent(orderRow.orderNumber)}${isOwnOrder ? "" : `&email=${encodeURIComponent(orderRow.email)}`}`}
            />
          }
        >
          Track this order
        </Button>
        {isOwnOrder && (
          <Button variant="outline" render={<Link href="/account/orders" />}>My orders</Button>
        )}
        <Button variant="outline" render={<Link href="/products" />}>Continue shopping</Button>
      </div>
    </div>
  )
}
