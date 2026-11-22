import Link from "next/link"
import { db } from "@/lib/db"
import { formatMoney } from "@/lib/money"
import { Card, CardContent } from "@/components/ui/card"
import { Package, Undo2, Star, Boxes, AlertTriangle, ArrowRight } from "lucide-react"

export const dynamic = "force-dynamic"

const since = () => new Date(Date.now() - 30 * 86_400_000)

export default async function AdminOverviewPage() {
  const [revenueAgg, orderCount, pendingRmas, pendingReviews, lowStock, outOfStock, recentOrders] = await Promise.all([
    db.order.aggregate({ where: { createdAt: { gte: since() }, status: { not: "cancelled" }, paymentStatus: "paid" }, _sum: { totalCents: true } }),
    db.order.count({ where: { createdAt: { gte: since() } } }),
    db.returnRequest.count({ where: { status: "requested" } }),
    db.review.count({ where: { status: "pending" } }),
    db.product.count({ where: { status: "active", stock: { gt: 0, lte: 10 } } }),
    db.product.count({ where: { status: "active", stock: 0 } }),
    db.order.findMany({ orderBy: { createdAt: "desc" }, take: 6, select: { id: true, orderNumber: true, email: true, totalCents: true, currency: true, status: true, createdAt: true } }),
  ])

  const stats = [
    { label: "Revenue (30d, paid)", value: formatMoney(revenueAgg._sum.totalCents ?? 0, "USD"), icon: Package, tone: "text-foreground" },
    { label: "Orders (30d)", value: String(orderCount), icon: Package, tone: "text-foreground" },
    { label: "RMAs awaiting action", value: String(pendingRmas), icon: Undo2, tone: pendingRmas > 0 ? "text-chart-4" : "text-foreground", href: "/admin/returns" },
    { label: "Reviews to moderate", value: String(pendingReviews), icon: Star, tone: pendingReviews > 0 ? "text-chart-4" : "text-foreground", href: "/admin/reviews" },
    { label: "Low stock products", value: String(lowStock), icon: Boxes, tone: lowStock > 0 ? "text-chart-4" : "text-foreground", href: "/admin/products" },
    { label: "Out of stock", value: String(outOfStock), icon: AlertTriangle, tone: outOfStock > 0 ? "text-destructive" : "text-foreground", href: "/admin/products" },
  ]

  return (
    <div>
      <h2 className="text-lg font-semibold text-foreground">Overview</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">Last 30 days unless noted. Data is live from the store database.</p>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-3">
        {stats.map((s) => {
          const Icon = s.icon
          const body = (
            <Card key={s.label} className="h-full">
              <CardContent className="pt-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{s.label}</p>
                  <Icon className="size-4 text-muted-foreground" />
                </div>
                <p className={`mt-2 text-2xl font-bold ${s.tone}`}>{s.value}</p>
              </CardContent>
            </Card>
          )
          return s.href ? <Link key={s.label} href={s.href} className="transition-opacity hover:opacity-80">{body}</Link> : body
        })}
      </div>

      <div className="mt-8">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground">Latest orders</h3>
          <Link href="/admin/orders" className="flex items-center gap-1 text-xs font-medium text-primary hover:underline">All orders <ArrowRight className="size-3" /></Link>
        </div>
        <div className="mt-2 overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
              <tr><th className="px-4 py-2">Order</th><th className="px-4 py-2">Email</th><th className="px-4 py-2">Total</th><th className="px-4 py-2">Status</th><th className="px-4 py-2">Placed</th></tr>
            </thead>
            <tbody className="divide-y divide-border">
              {recentOrders.map((o) => (
                <tr key={o.id} className="hover:bg-muted/30">
                  <td className="px-4 py-2"><Link href={`/admin/orders/${o.id}`} className="font-medium text-primary hover:underline">{o.orderNumber}</Link></td>
                  <td className="px-4 py-2 text-muted-foreground">{o.email}</td>
                  <td className="px-4 py-2">{formatMoney(o.totalCents, o.currency)}</td>
                  <td className="px-4 py-2"><span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase text-muted-foreground">{o.status}</span></td>
                  <td className="px-4 py-2 text-muted-foreground">{o.createdAt.toLocaleDateString()}</td>
                </tr>
              ))}
              {recentOrders.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">No orders yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
