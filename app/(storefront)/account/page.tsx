import Link from "next/link"
import { getSessionCustomer } from "@/lib/auth"
import { db } from "@/lib/db"
import { redirect } from "next/navigation"
import { formatMoney } from "@/lib/money"
import { Package, Heart, Ruler, ArrowRight } from "lucide-react"

export const dynamic = "force-dynamic"

export default async function AccountOverviewPage() {
  const customer = await getSessionCustomer()
  if (!customer) redirect("/auth/sign-in?next=/account")

  const [orderCount, activeOrders, wishlistCount, fitProfile, lastOrder] = await Promise.all([
    db.order.count({ where: { customerId: customer.id, paymentStatus: "paid" } }),
    db.order.count({ where: { customerId: customer.id, status: { in: ["processing", "shipped"] } } }),
    db.wishlistItem.count({ where: { customerId: customer.id } }),
    db.fitProfile.findUnique({ where: { customerId: customer.id }, select: { updatedAt: true } }),
    db.order.findFirst({ where: { customerId: customer.id }, orderBy: { createdAt: "desc" }, include: { items: true } }),
  ])

  const stats = [
    { icon: Package, label: "Paid orders", value: String(orderCount), href: "/account/orders" },
    { icon: Package, label: "In transit", value: String(activeOrders), href: "/account/orders" },
    { icon: Heart, label: "Wishlist items", value: String(wishlistCount), href: "/account/wishlist" },
    { icon: Ruler, label: "Fit Passport", value: fitProfile ? "Active" : "Not set up", href: "/account/fit-passport" },
  ]

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon
          return (
            <Link key={stat.label} href={stat.href} className="rounded-xl border border-border bg-card p-4 transition-colors hover:border-foreground/20">
              <Icon className="size-5 text-primary" />
              <p className="mt-2 text-xl font-bold text-foreground">{stat.value}</p>
              <p className="text-xs text-muted-foreground">{stat.label}</p>
            </Link>
          )
        })}
      </div>

      <div className="rounded-xl border border-border bg-card p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-foreground">Latest order</h2>
          <Link href="/account/orders" className="flex items-center gap-1 text-xs font-medium text-primary hover:underline">
            View all <ArrowRight className="size-3" />
          </Link>
        </div>
        {lastOrder ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-foreground">{lastOrder.orderNumber} <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium uppercase text-muted-foreground">{lastOrder.status}</span></p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {lastOrder.items.length} item{lastOrder.items.length === 1 ? "" : "s"} · {formatMoney(lastOrder.totalCents, lastOrder.currency)} · {new Date(lastOrder.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
              </p>
            </div>
            <Link href={`/account/orders/${lastOrder.id}`} className="text-sm font-medium text-foreground hover:underline">Details →</Link>
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">No orders yet — <Link href="/products" className="font-medium text-foreground hover:underline">browse the catalog</Link>.</p>
        )}
      </div>

      {!customer.emailVerifiedAt && (
        <div className="rounded-xl border border-chart-4/40 bg-chart-4/5 p-4 text-sm">
          <p className="font-medium text-foreground">Verify your email</p>
          <p className="mt-0.5 text-xs text-muted-foreground">We sent a verification link when you signed up. Check your inbox — it unlocks order updates and receipt delivery.</p>
        </div>
      )}

      {!fitProfile && (
        <Link href="/account/fit-passport" className="flex items-center justify-between gap-4 rounded-xl border border-primary/30 bg-primary/5 p-4 transition-colors hover:border-primary/50">
          <div>
            <p className="text-sm font-semibold text-foreground">Set up your Fit Passport</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Six measurements, stored as a privacy-preserving vector — get a recommended size on every PDP.</p>
          </div>
          <ArrowRight className="size-5 shrink-0 text-primary" />
        </Link>
      )}
    </div>
  )
}
