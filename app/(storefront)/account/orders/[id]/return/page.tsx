import { notFound, redirect } from "next/navigation"
import { getSessionCustomer } from "@/lib/auth"
import { db } from "@/lib/db"
import { ReturnRequestForm } from "./return-form"

export const dynamic = "force-dynamic"

export default async function ReturnRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const customer = await getSessionCustomer()
  if (!customer) redirect(`/auth/sign-in?next=/account/orders/${id}/return`)

  const order = await db.order.findFirst({
    where: { id, customerId: customer.id },
    include: {
      items: true,
      returnRequests: { select: { status: true } },
    },
  })
  if (!order) notFound()
  if (order.paymentStatus !== "paid") redirect(`/account/orders/${order.id}`)

  // Exchange targets: size variants of the same products that are in stock.
  const productIds = [...new Set(order.items.map((i) => i.productId).filter((v): v is string => Boolean(v)))]
  const variants = await db.variant.findMany({
    where: { productId: { in: productIds }, type: "size", stock: { gt: 0 } },
    select: { id: true, productId: true, value: true, stock: true },
    orderBy: { value: "asc" },
  })

  return (
    <div className="max-w-2xl">
      <h2 className="text-xl font-bold text-foreground">Return or exchange — {order.orderNumber}</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {order.fitGuarantee ? "Fit Guarantee order: if it doesn't fit, your first size exchange ships free both ways." : "30-day returns on unworn items with tags."}
      </p>
      <ReturnRequestForm
        orderNumber={order.orderNumber}
        fitGuarantee={order.fitGuarantee}
        items={order.items.map((i) => ({ id: i.id, name: i.name, variantLabel: i.variantLabel, quantity: i.quantity, unitPriceCents: i.unitPriceCents, productId: i.productId }))}
        exchangeVariants={variants}
        hasOpenRequest={order.returnRequests.some((r) => ["requested", "approved", "in_transit", "received"].includes(r.status))}
      />
    </div>
  )
}
