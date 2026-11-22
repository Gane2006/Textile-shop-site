import Link from "next/link"
import { db } from "@/lib/db"
import { Prisma } from "@prisma/client"
import { formatMoney } from "@/lib/money"
import { cn } from "@/lib/utils"

export const dynamic = "force-dynamic"

const STATUSES = ["all", "pending", "processing", "shipped", "delivered", "cancelled", "refunded"] as const

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  const { status = "all", q = "" } = await searchParams
  const where: Record<string, unknown> = {}
  if (STATUSES.includes(status as (typeof STATUSES)[number]) && status !== "all") where.status = status
  const query = q.trim()
  if (query) {
    // SQLite is case-insensitive for ASCII LIKE already; Prisma's mode:"insensitive" is Postgres-only.
    where.OR = [{ orderNumber: { contains: query } }, { email: { contains: query } }]
  }
  const orders = await db.order.findMany({
    where: where as Prisma.OrderWhereInput,
    orderBy: { createdAt: "desc" },
    take: 100,
    select: { id: true, orderNumber: true, email: true, totalCents: true, currency: true, status: true, paymentStatus: true, createdAt: true },
  })

  return (
    <div>
      <h2 className="text-lg font-semibold text-foreground">Orders</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">Latest 100 orders. Filter by status or search order number / email.</p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {STATUSES.map((s) => (
          <Link
            key={s}
            href={s === "all" ? "/admin/orders" : `/admin/orders?status=${s}`}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium capitalize transition-colors",
              status === s || (s === "all" && (!status || status === "all"))
                ? "border-primary bg-primary/10 text-primary"
                : "border-border text-muted-foreground hover:text-foreground",
            )}
          >
            {s}
          </Link>
        ))}
        <form action="/admin/orders" method="get" className="ml-auto flex gap-2" role="search">
          <input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Search number or email…"
            className="h-8 w-56 rounded-md border border-border bg-background px-2 text-xs outline-none focus:ring-1 focus:ring-primary"
            aria-label="Search orders"
          />
          <button type="submit" className="h-8 rounded-md border border-border px-3 text-xs font-medium text-foreground hover:bg-muted">Search</button>
        </form>
      </div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
            <tr><th className="px-4 py-2">Order</th><th className="px-4 py-2">Email</th><th className="px-4 py-2">Total</th><th className="px-4 py-2">Status</th><th className="px-4 py-2">Payment</th><th className="px-4 py-2">Placed</th></tr>
          </thead>
          <tbody className="divide-y divide-border">
            {orders.map((o) => (
              <tr key={o.id} className="hover:bg-muted/30">
                <td className="px-4 py-2"><Link href={`/admin/orders/${o.id}`} className="font-medium text-primary hover:underline">{o.orderNumber}</Link></td>
                <td className="px-4 py-2 text-muted-foreground">{o.email}</td>
                <td className="px-4 py-2">{formatMoney(o.totalCents, o.currency)}</td>
                <td className="px-4 py-2"><span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase text-muted-foreground">{o.status}</span></td>
                <td className="px-4 py-2 text-xs text-muted-foreground">{o.paymentStatus}</td>
                <td className="px-4 py-2 text-muted-foreground">{o.createdAt.toLocaleDateString()}</td>
              </tr>
            ))}
            {orders.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center text-muted-foreground">No orders match.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
