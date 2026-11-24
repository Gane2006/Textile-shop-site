import Link from "next/link"
import Image from "next/image"
import { notFound } from "next/navigation"
import { ArrowLeft, ClipboardList, CreditCard, MapPin, Package, Truck, UserRound } from "lucide-react"

import { db } from "@/lib/db"
import { formatMoney } from "@/lib/money"
import { AdminPage } from "@/components/admin/admin-page"
import { EmptyState } from "@/components/admin/empty-state"
import { StatusPill } from "@/components/admin/status-pill"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { OrderStatusForm } from "./order-status-form"
import { InvoiceAutoPrint, PrintButton } from "./invoice-print"

export const dynamic = "force-dynamic"

type NoteJson = { id?: string; message?: string; author?: string; date?: string }
type AddressJson = {
  name?: string
  street?: string
  city?: string
  state?: string
  zip?: string
  country?: string
  phone?: string
}

const STATUS_RANK: Record<string, number> = {
  pending: 1,
  processing: 2,
  shipped: 3,
  delivered: 4,
  refunded: 4,
  cancelled: 0,
}

function addressLines(address: AddressJson): string[] {
  return [
    address.name ?? "",
    address.street ?? "",
    [address.city, address.state, address.zip].filter(Boolean).join(", "),
    address.country ?? "",
    address.phone ? `Phone: ${address.phone}` : "",
  ].filter(Boolean)
}

export default async function AdminOrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ print?: string }>
}) {
  const [{ id }, { print }] = await Promise.all([params, searchParams])
  const isPrintView = print === "1"

  const order = await db.order.findUnique({
    where: { id },
    include: {
      items: { orderBy: { id: "asc" } },
      returnRequests: { orderBy: { createdAt: "desc" } },
      customer: { select: { id: true, name: true, email: true } },
    },
  })
  if (!order) notFound()

  const rawNotes = (Array.isArray(order.notes) ? order.notes : []) as unknown as NoteJson[]
  const auditNotes = rawNotes
    .filter((note) => note && typeof note.message === "string" && typeof note.date === "string" && !Number.isNaN(new Date(note.date).getTime()))
    .map((note, index) => ({ ...note, key: note.id ?? `note-${index}` }))
    .sort((a, b) => new Date(b.date!).getTime() - new Date(a.date!).getTime())

  function statusNoteDate(target: string): Date | null {
    const note = auditNotes.find((entry) => entry.message?.includes(`→ ${target}`))
    if (!note?.date) return null
    const date = new Date(note.date)
    return Number.isNaN(date.getTime()) ? null : date
  }

  const rank = STATUS_RANK[order.status] ?? 1
  const timeline = [
    { label: "Placed", detail: "Order created", at: order.createdAt, reached: true },
    { label: "Processing", detail: "Confirmed and being prepared", at: statusNoteDate("processing"), reached: rank >= 2 },
    {
      label: "Shipped",
      detail: order.trackingNumber ? `Tracking ${order.trackingNumber}` : "Handed to carrier",
      at: statusNoteDate("shipped"),
      reached: rank >= 3,
    },
    { label: "Delivered", detail: "Delivery confirmed", at: statusNoteDate("delivered"), reached: rank >= 4 },
  ]
  const terminal =
    order.status === "cancelled" || order.status === "refunded"
      ? { label: order.status === "refunded" ? "Refunded" : "Cancelled", at: order.updatedAt }
      : null

  const shipping = (typeof order.shippingAddress === "object" && order.shippingAddress !== null
    ? order.shippingAddress
    : {}) as AddressJson
  const billing = (order.billingAddress && typeof order.billingAddress === "object" ? order.billingAddress : null) as AddressJson | null

  const invoice = (
    <div data-invoice className="rounded-xl bg-card p-6 ring-1 ring-foreground/10 sm:p-10">
      <div className="flex flex-wrap items-start justify-between gap-6 border-b border-border pb-6">
        <div>
          <p className="font-heading text-xl font-semibold">Lakshimi Textiles</p>
          <p className="text-xs text-muted-foreground">Everyday Essentials</p>
        </div>
        <div className="text-right">
          <p className="text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">Invoice</p>
          <p data-admin-mono className="font-heading text-lg font-semibold">{order.orderNumber}</p>
          <p className="text-xs text-muted-foreground">{order.createdAt.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</p>
        </div>
      </div>
      <div className="grid gap-6 border-b border-border py-6 sm:grid-cols-2">
        <div>
          <p className="text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">Bill to</p>
          {billing ? (
            <address className="mt-2 text-sm not-italic">{addressLines(billing).map((line) => <span key={line} className="block">{line}</span>)}</address>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">{order.email}</p>
          )}
        </div>
        <div>
          <p className="text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">Ship to</p>
          <address className="mt-2 text-sm not-italic">{addressLines(shipping).map((line) => <span key={line} className="block">{line}</span>)}</address>
        </div>
      </div>
      <div className="mt-6">
        <table className="w-full text-sm" data-admin-table>
          <thead className="text-left">
            <tr>
              <th className="pb-2">Item</th>
              <th className="pb-2 text-right">Qty</th>
              <th className="pb-2 text-right">Unit</th>
              <th className="pb-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item) => (
              <tr key={item.id}>
                <td className="py-2">
                  <span className="block font-medium">{item.name}</span>
                  {item.variantLabel && <span className="block text-xs text-muted-foreground">{item.variantLabel}</span>}
                </td>
                <td data-admin-number className="py-2 text-right">{item.quantity}</td>
                <td data-admin-number className="py-2 text-right">{formatMoney(item.unitPriceCents, order.currency)}</td>
                <td data-admin-number className="py-2 text-right">{formatMoney(item.unitPriceCents * item.quantity, order.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-6 ml-auto max-w-xs space-y-1.5 text-sm">
        <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span data-admin-number>{formatMoney(order.subtotalCents, order.currency)}</span></div>
        {order.discountCents > 0 && <div className="flex justify-between"><span className="text-muted-foreground">Discount {order.discountCode && `(${order.discountCode})`}</span><span data-admin-number>−{formatMoney(order.discountCents, order.currency)}</span></div>}
        <div className="flex justify-between"><span className="text-muted-foreground">Shipping</span><span data-admin-number>{formatMoney(order.shippingCents, order.currency)}</span></div>
        <div className="flex justify-between"><span className="text-muted-foreground">Tax</span><span data-admin-number>{formatMoney(order.taxCents, order.currency)}</span></div>
        <div className="flex justify-between border-t border-border pt-2 font-heading text-base font-semibold"><span>Total</span><span data-admin-number>{formatMoney(order.totalCents, order.currency)}</span></div>
      </div>
      <p className="mt-8 border-t border-border pt-4 text-center text-xs text-muted-foreground">
        Payment: {order.paymentStatus} · Thank you for shopping with Lakshimi Textiles.
      </p>
    </div>
  )

  if (isPrintView) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-6">
        <InvoiceAutoPrint />
        <div data-print-hide className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <Button variant="ghost" size="sm" render={<Link href={`/admin/orders/${order.id}`} />}>
            <ArrowLeft aria-hidden="true" />
            Back to order
          </Button>
          <PrintButton />
        </div>
        {invoice}
      </div>
    )
  }

  return (
    <AdminPage
      eyebrow="Commerce / Orders"
      title={`Order ${order.orderNumber}`}
      description={`Placed ${order.createdAt.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })} · ${order.email}`}
      actions={
        <>
          <Button variant="ghost" size="sm" render={<Link href="/admin/orders" />}>
            <ArrowLeft aria-hidden="true" />
            All orders
          </Button>
          <Button variant="outline" size="sm" render={<Link href={`/admin/orders/${order.id}?print=1`} />}>
            <ClipboardList aria-hidden="true" />
            Invoice / print
          </Button>
          <PrintButton />
        </>
      }
    >
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <StatusPill status={order.status} />
        <StatusPill status={order.paymentStatus} label={`payment: ${order.paymentStatus.replaceAll("_", " ")}`} />
        {order.fitGuarantee && <span className="rounded-full bg-chart-2/15 px-2 py-0.5 text-[11px] font-medium text-chart-2">Fit guarantee</span>}
        <span data-admin-mono className="text-xs text-muted-foreground">ID {order.id}</span>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Items ({order.items.length})</CardTitle>
              <Package className="size-4 text-muted-foreground" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              {order.items.length === 0 ? (
                <EmptyState icon={Package} title="No line items" message="This order has no stored line items; the totals below are still authoritative." />
              ) : (
                <div className="overflow-hidden rounded-lg ring-1 ring-foreground/10">
                  <table className="w-full text-sm" data-admin-table>
                    <thead className="bg-muted/50 text-left">
                      <tr>
                        <th className="px-3 py-2">Product</th>
                        <th className="px-3 py-2 text-right">Qty</th>
                        <th className="px-3 py-2 text-right">Unit</th>
                        <th className="px-3 py-2 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {order.items.map((item) => (
                        <tr key={item.id}>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-3">
                              {item.image?.startsWith("http") ? (
                                <Image src={item.image} alt="" width={40} height={40} className="size-10 rounded-lg object-cover ring-1 ring-foreground/10" />
                              ) : (
                                <span className="grid size-10 place-items-center rounded-lg bg-muted text-xs font-semibold">{item.name.slice(0, 2).toUpperCase()}</span>
                              )}
                              <div className="min-w-0">
                                <span className="block truncate font-medium">{item.name}</span>
                                {item.variantLabel && <span className="block text-xs text-muted-foreground">{item.variantLabel}</span>}
                              </div>
                            </div>
                          </td>
                          <td data-admin-number className="px-3 py-2.5 text-right">{item.quantity}</td>
                          <td data-admin-number className="px-3 py-2.5 text-right text-muted-foreground">{formatMoney(item.unitPriceCents, order.currency)}</td>
                          <td data-admin-number className="px-3 py-2.5 text-right font-medium">{formatMoney(item.unitPriceCents * item.quantity, order.currency)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Status timeline</CardTitle>
              <p className="text-xs text-muted-foreground">Milestone times come from the order audit notes where recorded</p>
            </CardHeader>
            <CardContent>
              <ol className="ml-2 space-y-5 border-l border-border pl-6">
                {timeline.map((step) => (
                  <li key={step.label} className="relative">
                    <span
                      className={`absolute -left-[31px] top-0.5 size-3 rounded-full ring-4 ring-card ${step.reached ? "bg-primary" : "bg-muted-foreground/30"}`}
                      aria-hidden="true"
                    />
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className={`text-sm font-medium ${step.reached ? "" : "text-muted-foreground"}`}>{step.label}</p>
                      {step.reached && step.at && (
                        <time dateTime={step.at.toISOString()} className="text-[11px] text-muted-foreground">
                          {step.at.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
                        </time>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">{step.detail}</p>
                  </li>
                ))}
                {terminal && (
                  <li className="relative">
                    <span className="absolute -left-[31px] top-0.5 size-3 rounded-full bg-destructive ring-4 ring-card" aria-hidden="true" />
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-sm font-medium text-destructive">{terminal.label}</p>
                      <time dateTime={terminal.at.toISOString()} className="text-[11px] text-muted-foreground">
                        {terminal.at.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
                      </time>
                    </div>
                    <p className="text-xs text-muted-foreground">Order is no longer in active fulfilment</p>
                  </li>
                )}
              </ol>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Audit trail</CardTitle>
              <p className="text-xs text-muted-foreground">Status and tracking changes written by staff actions</p>
            </CardHeader>
            <CardContent>
              {auditNotes.length === 0 ? (
                <EmptyState icon={ClipboardList} title="No audit notes yet" message="Status changes and bulk updates will be recorded here." />
              ) : (
                <ul className="divide-y divide-border">
                  {auditNotes.map((note) => (
                    <li key={note.key} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-baseline sm:justify-between">
                      <span className="text-sm">{note.message}</span>
                      <span className="text-[11px] text-muted-foreground">
                        {note.author} · {new Date(note.date!).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Fulfilment</CardTitle>
              <p className="text-xs text-muted-foreground">Update status and carrier tracking</p>
            </CardHeader>
            <CardContent>
              <OrderStatusForm orderId={order.id} currentStatus={order.status} currentTracking={order.trackingNumber ?? ""} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Totals</CardTitle>
              <CreditCard className="size-4 text-muted-foreground" aria-hidden="true" />
            </CardHeader>
            <CardContent className="space-y-1.5 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span data-admin-number>{formatMoney(order.subtotalCents, order.currency)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Discount</span><span data-admin-number>{formatMoney(-order.discountCents, order.currency)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Shipping</span><span data-admin-number>{formatMoney(order.shippingCents, order.currency)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Tax</span><span data-admin-number>{formatMoney(order.taxCents, order.currency)}</span></div>
              <div className="mt-2 flex justify-between border-t border-border pt-2 font-heading text-base font-semibold">
                <span>Total</span><span data-admin-number>{formatMoney(order.totalCents, order.currency)}</span>
              </div>
              <p className="pt-2 text-[11px] text-muted-foreground">
                Method: {order.shippingMethod} · Currency: {order.currency}
                {order.stripePaymentIntentId ? " · Stripe payment recorded" : " · No Stripe payment intent"}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Customer</CardTitle>
              <UserRound className="size-4 text-muted-foreground" aria-hidden="true" />
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p className="font-medium">{order.customer?.name ?? "Guest checkout"}</p>
              <p className="break-all text-muted-foreground">{order.email}</p>
              {order.customer ? (
                <p className="text-xs text-muted-foreground">Account ID <span data-admin-mono>{order.customer.id}</span></p>
              ) : null}
              <Button variant="outline" size="sm" render={<Link href={`/admin/orders?q=${encodeURIComponent(order.email)}`} />}>
                All orders for this customer
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle><MapPin className="mr-1 inline size-4" aria-hidden="true" />Addresses</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div>
                <p className="text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">Shipping</p>
                <address className="mt-1 not-italic text-muted-foreground">
                  {addressLines(shipping).map((line) => <span key={line} className="block">{line}</span>)}
                </address>
              </div>
              {billing && (
                <div className="border-t border-border pt-3">
                  <p className="text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">Billing</p>
                  <address className="mt-1 not-italic text-muted-foreground">
                    {addressLines(billing).map((line) => <span key={line} className="block">{line}</span>)}
                  </address>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle><Truck className="mr-1 inline size-4" aria-hidden="true" />Returns</CardTitle>
            </CardHeader>
            <CardContent>
              {order.returnRequests.length === 0 ? (
                <p className="text-sm text-muted-foreground">No returns or exchanges for this order.</p>
              ) : (
                <ul className="space-y-2">
                  {order.returnRequests.map((rma) => (
                    <li key={rma.id} className="flex items-center justify-between gap-2 text-sm">
                      <Link href={`/admin/returns?q=${rma.rmaCode}`} data-admin-mono className="font-medium text-primary hover:underline">{rma.rmaCode}</Link>
                      <StatusPill status={rma.status} />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="mt-5" data-print-hide>
        {invoice}
      </div>
    </AdminPage>
  )
}
