import Link from "next/link"
import { notFound } from "next/navigation"
import { db } from "@/lib/db"
import { formatMoney } from "@/lib/money"
import { Card, CardContent } from "@/components/ui/card"
import { OrderStatusForm } from "./order-status-form"

export const dynamic = "force-dynamic"

interface AddressJson { name?: string; street?: string; city?: string; state?: string; zip?: string; country?: string; phone?: string }
interface NoteJson { id: string; message: string; author: string; date: string }

export default async function AdminOrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const order = await db.order.findUnique({
    where: { id },
    include: { items: true, returnRequests: { orderBy: { createdAt: "desc" } } },
  })
  if (!order) notFound()

  const address = (order.shippingAddress ?? {}) as AddressJson
  const notes = (Array.isArray(order.notes) ? order.notes : []) as unknown as NoteJson[]

  return (
    <div>
      <Link href="/admin/orders" className="text-xs font-medium text-muted-foreground hover:text-foreground">← Back to orders</Link>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-foreground">{order.orderNumber}</h2>
          <p className="text-sm text-muted-foreground">{order.email} · placed {order.createdAt.toLocaleString()}{order.fitGuarantee ? " · Fit Guarantee" : ""}</p>
        </div>
        <div className="text-right">
          <p className="text-xl font-bold text-foreground">{formatMoney(order.totalCents, order.currency)}</p>
          <p className="text-xs text-muted-foreground">payment: {order.paymentStatus}{order.stripePaymentIntentId ? " · Stripe" : ""}</p>
        </div>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardContent className="pt-5">
            <h3 className="text-sm font-semibold text-foreground">Update status</h3>
            <OrderStatusForm orderId={order.id} currentStatus={order.status} currentTracking={order.trackingNumber ?? ""} />
            {order.trackingNumber && <p className="mt-3 text-xs text-muted-foreground">Current tracking: <span className="font-mono text-foreground">{order.trackingNumber}</span></p>}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardContent className="pt-5">
            <h3 className="text-sm font-semibold text-foreground">Items</h3>
            <ul className="mt-2 divide-y divide-border">
              {order.items.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="font-medium text-foreground">{item.name}</span>
                    {item.variantLabel && <span className="text-muted-foreground"> · {item.variantLabel}</span>}
                    <span className="block text-xs text-muted-foreground">qty {item.quantity}</span>
                  </span>
                  <span className="shrink-0 text-foreground">{formatMoney(item.unitPriceCents * item.quantity, order.currency)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 space-y-1 border-t border-border pt-3 text-xs text-muted-foreground">
              <div className="flex justify-between"><span>Subtotal</span><span>{formatMoney(order.subtotalCents, order.currency)}</span></div>
              {order.discountCents > 0 && <div className="flex justify-between"><span>Discount{order.discountCode ? ` (${order.discountCode})` : ""}</span><span>−{formatMoney(order.discountCents, order.currency)}</span></div>}
              <div className="flex justify-between"><span>Shipping</span><span>{formatMoney(order.shippingCents, order.currency)}</span></div>
              <div className="flex justify-between"><span>Tax</span><span>{formatMoney(order.taxCents, order.currency)}</span></div>
              <div className="flex justify-between border-t border-border pt-1 text-sm font-semibold text-foreground"><span>Total</span><span>{formatMoney(order.totalCents, order.currency)}</span></div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardContent className="pt-5">
            <h3 className="text-sm font-semibold text-foreground">Ship to</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              <span className="font-medium text-foreground">{address.name}</span><br />
              {address.street}<br />
              {address.city}, {address.state} {address.zip}<br />
              {address.country}{address.phone ? <><br />{address.phone}</> : null}
            </p>
            <h3 className="mt-4 text-sm font-semibold text-foreground">Returns</h3>
            {order.returnRequests.length === 0 ? (
              <p className="mt-1 text-xs text-muted-foreground">No RMA requests for this order.</p>
            ) : (
              <ul className="mt-1 divide-y divide-border text-sm">
                {order.returnRequests.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="font-mono text-xs">{r.rmaCode}</span>
                    <span className="text-xs capitalize text-muted-foreground">{r.type} · {r.reason}</span>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase text-muted-foreground">{r.status}</span>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/admin/returns" className="mt-2 inline-block text-xs font-medium text-primary hover:underline">Go to Returns queue →</Link>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <h3 className="text-sm font-semibold text-foreground">Audit notes</h3>
            {notes.length === 0 ? (
              <p className="mt-1 text-xs text-muted-foreground">No notes yet. Status changes made here are logged automatically.</p>
            ) : (
              <ol className="mt-2 max-h-64 space-y-2 overflow-y-auto text-xs">
                {notes.slice().reverse().map((n) => (
                  <li key={n.id} className="rounded-lg bg-muted/40 p-2">
                    <p className="text-foreground">{n.message}</p>
                    <p className="mt-0.5 text-[10px] text-muted-foreground">{n.author} · {new Date(n.date).toLocaleString()}</p>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
