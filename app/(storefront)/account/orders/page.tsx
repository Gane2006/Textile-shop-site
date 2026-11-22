import Link from "next/link"
import { getSessionCustomer } from "@/lib/auth"
import { db } from "@/lib/db"
import { redirect } from "next/navigation"
import { formatMoney } from "@/lib/money"
import { Package } from "lucide-react"

export const dynamic = "force-dynamic"

const STATUS_STYLE: Record<string, string> = {
  pending: "bg-muted text-muted-foreground",
  processing: "bg-chart-4/10 text-chart-4",
  shipped: "bg-primary/10 text-primary",
  delivered: "bg-chart-3/10 text-chart-3",
  cancelled: "bg-destructive/10 text-destructive",
  refunded: "bg-destructive/10 text-destructive",
}

export default async function OrdersPage() {
  const customer = await getSessionCustomer()
  if (!customer) redirect("/auth/sign-in?next=/account/orders")

  const orders = await db.order.findMany({
    where: { customerId: customer.id },
    orderBy: { createdAt: "desc" },
    include: { items: { select: { id: true } } },
    take: 50,
  })

  if (orders.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-card py-16 text-center">
        <Package className="size-10 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">No orders yet.</p>
        <Link href="/products" className="text-sm font-medium text-foreground hover:underline">Browse the catalog →</Link>
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-left">
          <tr>
            <th className="px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">Order</th>
            <th className="hidden px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground sm:table-cell">Date</th>
            <th className="hidden px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground md:table-cell">Items</th>
            <th className="px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">Status</th>
            <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {orders.map((order) => (
            <tr key={order.id} className="transition-colors hover:bg-muted/30">
              <td className="px-4 py-3">
                <Link href={`/account/orders/${order.id}`} className="font-medium text-foreground hover:underline">{order.orderNumber}</Link>
              </td>
              <td className="hidden px-4 py-3 text-muted-foreground sm:table-cell">{new Date(order.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</td>
              <td className="hidden px-4 py-3 text-muted-foreground md:table-cell">{order.items.length}</td>
              <td className="px-4 py-3"><span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${STATUS_STYLE[order.status] ?? "bg-muted text-muted-foreground"}`}>{order.status}</span></td>
              <td className="px-4 py-3 text-right font-medium text-foreground">{formatMoney(order.totalCents, order.currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
