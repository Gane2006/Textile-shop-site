import Link from "next/link"
import Image from "next/image"
import {
  ArrowRight,
  Boxes,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock3,
  Mail,
  MessageCircleQuestion,
  Package,
  Star,
  Undo2,
  Webhook,
  type LucideIcon,
} from "lucide-react"

import { db } from "@/lib/db"
import { formatMoney, roundHalfUp } from "@/lib/money"
import { AdminPage } from "@/components/admin/admin-page"
import { BarChart } from "@/components/admin/bar-chart"
import { EmptyState } from "@/components/admin/empty-state"
import { StatCard } from "@/components/admin/stat-card"
import { StatusPill } from "@/components/admin/status-pill"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export const dynamic = "force-dynamic"

const DAY_MS = 86_400_000
const HOUR_MS = 3_600_000
const dayKey = (date: Date) => date.toISOString().slice(0, 10)
const REFUND_PAYMENT_STATUSES = ["refunded", "partially_refunded"] as const

function percentDelta(current: number, previous: number): number | null {
  if (previous <= 0) return current > 0 ? 100 : null
  return roundHalfUp(((current - previous) / previous) * 1000) / 10
}

type Activity = {
  id: string
  at: Date
  icon: LucideIcon
  title: string
  detail: string
  href: string
}

export default async function AdminOverviewPage() {
  const now = new Date()
  const currentStart = new Date(now.getTime() - 30 * DAY_MS)
  const previousStart = new Date(now.getTime() - 60 * DAY_MS)
  const slaCutoff = new Date(now.getTime() - 48 * HOUR_MS)

  /*
   * Figure-to-query map (no figure on this page is hard-coded):
   *  • Paid revenue, paid orders and AOV → db.order.aggregate + db.order.count for the current
   *    and previous 30-day windows; AOV = roundHalfUp(revenueCents / paidOrders).
   *  • Order count and refund rate → db.order.count (all orders) and db.order.count filtered to
   *    refunded / partially_refunded payment statuses in each window.
   *  • Sparklines and the 30-day revenue chart → ONE bounded db.order.findMany projection for
   *    60 days, bucketed by UTC day in memory. A single query, never one query per day.
   *  • Orders-by-status funnel → db.order.groupBy({ by: ["status"] }) for the current window.
   *  • Top 5 products → db.orderItem.groupBy({ by: ["productId", "name"] }) restricted to paid
   *    orders, then one db.product.findMany for thumbnails/SKUs (two queries total).
   *  • Action-needed counts → independent db.*.count() calls; the 48h SLA uses createdAt < cutoff.
   *  • Recent activity → six small db.*.findMany projections merged and sorted in JS.
   */
  const [
    currentRevenueAgg,
    previousRevenueAgg,
    currentPaidCount,
    previousPaidCount,
    currentOrderCount,
    previousOrderCount,
    currentRefundCount,
    previousRefundCount,
    orderSeries,
    statusGroups,
    topItems,
    pendingRmas,
    overdueRmas,
    pendingReviews,
    unansweredQuestions,
    lowStock,
    outOfStock,
    failedEmails,
    recentOrders,
    recentRmas,
    recentReviews,
    recentQuestions,
    recentEmails,
    recentWebhooks,
  ] = await Promise.all([
    // Paid revenue, current 30 days.
    db.order.aggregate({
      where: { createdAt: { gte: currentStart, lt: now }, paymentStatus: "paid" },
      _sum: { totalCents: true },
    }),
    // Paid revenue, previous 30 days (for the delta).
    db.order.aggregate({
      where: { createdAt: { gte: previousStart, lt: currentStart }, paymentStatus: "paid" },
      _sum: { totalCents: true },
    }),
    // Paid order count, current 30 days (AOV denominator).
    db.order.count({ where: { createdAt: { gte: currentStart, lt: now }, paymentStatus: "paid" } }),
    // Paid order count, previous 30 days.
    db.order.count({ where: { createdAt: { gte: previousStart, lt: currentStart }, paymentStatus: "paid" } }),
    // All orders, current 30 days (order KPI + refund-rate denominator).
    db.order.count({ where: { createdAt: { gte: currentStart, lt: now } } }),
    // All orders, previous 30 days.
    db.order.count({ where: { createdAt: { gte: previousStart, lt: currentStart } } }),
    // Refund-flagged orders, current 30 days.
    db.order.count({
      where: { createdAt: { gte: currentStart, lt: now }, paymentStatus: { in: [...REFUND_PAYMENT_STATUSES] } },
    }),
    // Refund-flagged orders, previous 30 days.
    db.order.count({
      where: { createdAt: { gte: previousStart, lt: currentStart }, paymentStatus: { in: [...REFUND_PAYMENT_STATUSES] } },
    }),
    // One projection drives all four sparklines and the daily revenue chart.
    db.order.findMany({
      where: { createdAt: { gte: previousStart, lt: now } },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true, totalCents: true, paymentStatus: true },
    }),
    // Current-window status funnel.
    db.order.groupBy({
      by: ["status"],
      where: { createdAt: { gte: currentStart, lt: now } },
      _count: { _all: true },
    }),
    // Best sellers by units, from paid orders only.
    db.orderItem.groupBy({
      by: ["productId", "name"],
      where: {
        productId: { not: null },
        order: { paymentStatus: "paid", createdAt: { gte: currentStart, lt: now } },
      },
      _sum: { quantity: true },
      orderBy: { _sum: { quantity: "desc" } },
      take: 5,
    }),
    // Action-needed queue.
    db.returnRequest.count({ where: { status: "requested" } }),
    db.returnRequest.count({ where: { status: "requested", createdAt: { lt: slaCutoff } } }),
    db.review.count({ where: { status: "pending" } }),
    db.question.count({ where: { status: "approved", answer: null } }),
    db.product.count({ where: { status: "active", stock: { gt: 0, lte: 10 } } }),
    db.product.count({ where: { status: "active", stock: 0 } }),
    db.outboxEmail.count({ where: { status: "failed" } }),
    // Recent activity feed.
    db.order.findMany({
      orderBy: { createdAt: "desc" },
      take: 4,
      select: { id: true, orderNumber: true, email: true, totalCents: true, currency: true, createdAt: true },
    }),
    db.returnRequest.findMany({
      orderBy: { createdAt: "desc" },
      take: 3,
      select: { id: true, rmaCode: true, type: true, email: true, status: true, createdAt: true },
    }),
    db.review.findMany({
      orderBy: { createdAt: "desc" },
      take: 3,
      select: { id: true, author: true, rating: true, status: true, createdAt: true, product: { select: { name: true } } },
    }),
    db.question.findMany({
      orderBy: { createdAt: "desc" },
      take: 3,
      select: { id: true, author: true, question: true, answer: true, createdAt: true, product: { select: { name: true } } },
    }),
    db.outboxEmail.findMany({
      orderBy: { createdAt: "desc" },
      take: 3,
      select: { id: true, to: true, subject: true, status: true, createdAt: true },
    }),
    db.webhookEvent.findMany({
      orderBy: { receivedAt: "desc" },
      take: 3,
      select: { id: true, type: true, error: true, receivedAt: true },
    }),
  ])

  const topProductIds = topItems.map((item) => item.productId).filter((id): id is string => Boolean(id))
  const topProducts = topProductIds.length
    ? await db.product.findMany({
        where: { id: { in: topProductIds } },
        select: { id: true, slug: true, sku: true, image: true },
      })
    : []
  const topProductMap = new Map(topProducts.map((product) => [product.id, product] as const))

  const revenueCents = currentRevenueAgg._sum.totalCents ?? 0
  const previousRevenueCents = previousRevenueAgg._sum.totalCents ?? 0
  const aovCents = currentPaidCount > 0 ? roundHalfUp(revenueCents / currentPaidCount) : 0
  const previousAovCents = previousPaidCount > 0 ? roundHalfUp(previousRevenueCents / previousPaidCount) : 0
  const refundRate = currentOrderCount > 0 ? (currentRefundCount / currentOrderCount) * 100 : 0
  const previousRefundRate = previousOrderCount > 0 ? (previousRefundCount / previousOrderCount) * 100 : 0

  // Daily buckets — initialized in chronological order so Map iteration is the chart series.
  const dayBuckets = new Map<string, { revenue: number; orders: number; paid: number; refunds: number }>()
  for (let index = 0; index < 30; index++) {
    dayBuckets.set(dayKey(new Date(currentStart.getTime() + index * DAY_MS)), {
      revenue: 0,
      orders: 0,
      paid: 0,
      refunds: 0,
    })
  }
  for (const order of orderSeries) {
    const bucket = dayBuckets.get(dayKey(order.createdAt))
    if (!bucket) continue
    bucket.orders += 1
    if (order.paymentStatus === "paid") {
      bucket.revenue += order.totalCents
      bucket.paid += 1
    }
    if ((REFUND_PAYMENT_STATUSES as readonly string[]).includes(order.paymentStatus)) bucket.refunds += 1
  }
  const buckets = [...dayBuckets.values()]
  const revenueSeries = buckets.map((bucket) => bucket.revenue)
  const orderSeriesValues = buckets.map((bucket) => bucket.orders)
  const aovSeries = buckets.map((bucket) => (bucket.paid > 0 ? roundHalfUp(bucket.revenue / bucket.paid) : 0))
  const refundSeries = buckets.map((bucket) => (bucket.orders > 0 ? roundHalfUp((bucket.refunds / bucket.orders) * 1000) / 10 : 0))
  const chartData = Array.from({ length: 30 }, (_, index) => {
    const date = new Date(currentStart.getTime() + index * DAY_MS)
    return {
      label: date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
      value: revenueSeries[index] ?? 0,
      title: `${dayKey(date)} · ${formatMoney(revenueSeries[index] ?? 0, "USD")}`,
    }
  })

  const statusOrder = ["pending", "processing", "shipped", "delivered", "cancelled", "refunded"]
  const statusCounts = new Map(statusGroups.map((group) => [group.status, group._count._all] as const))
  const funnelMax = Math.max(1, ...statusCounts.values())
  const unlistedStatusCount = statusGroups.reduce(
    (total, group) => total + (statusOrder.includes(group.status) ? 0 : group._count._all),
    0,
  )

  const actionItems = [
    { label: "Returns awaiting review", hint: `${overdueRmas} over the 48h SLA`, count: pendingRmas, href: "/admin/returns?status=requested", icon: Undo2 },
    { label: "Reviews to moderate", hint: "Pending publication", count: pendingReviews, href: "/admin/reviews?status=pending", icon: Star },
    { label: "Unanswered questions", hint: "Customer Q&A backlog", count: unansweredQuestions, href: "/admin/reviews#questions", icon: MessageCircleQuestion },
    { label: "Low stock products", hint: "10 or fewer units left", count: lowStock, href: "/admin/products?filter=low", icon: Boxes },
    { label: "Out of stock", hint: "Active products with 0 units", count: outOfStock, href: "/admin/products?filter=out", icon: Boxes },
    { label: "Failed emails", hint: "Outbox delivery errors", count: failedEmails, href: "/admin/system/email?status=failed", icon: Mail },
  ].filter((item) => item.count > 0)

  const activities: Activity[] = [
    ...recentOrders.map((order) => ({
      id: `order-${order.id}`,
      at: order.createdAt,
      icon: ClipboardList,
      title: `Order ${order.orderNumber}`,
      detail: `${order.email} · ${formatMoney(order.totalCents, order.currency)}`,
      href: `/admin/orders/${order.id}`,
    })),
    ...recentRmas.map((rma) => ({
      id: `rma-${rma.id}`,
      at: rma.createdAt,
      icon: Undo2,
      title: `${rma.rmaCode} · ${rma.type}`,
      detail: `${rma.email} · ${rma.status.replaceAll("_", " ")}`,
      href: `/admin/returns?status=${rma.status}`,
    })),
    ...recentReviews.map((review) => ({
      id: `review-${review.id}`,
      at: review.createdAt,
      icon: Star,
      title: `Review of ${review.product.name}`,
      detail: `${review.author} · ${review.rating}★ · ${review.status}`,
      href: `/admin/reviews?status=${review.status}`,
    })),
    ...recentQuestions.map((question) => ({
      id: `question-${question.id}`,
      at: question.createdAt,
      icon: MessageCircleQuestion,
      title: `Question on ${question.product.name}`,
      detail: `${question.author} · ${question.answer ? "answered" : "awaiting an answer"}`,
      href: "/admin/reviews#questions",
    })),
    ...recentEmails.map((email) => ({
      id: `email-${email.id}`,
      at: email.createdAt,
      icon: Mail,
      title: `${email.status}: ${email.subject}`,
      detail: email.to,
      href: "/admin/system/email",
    })),
    ...recentWebhooks.map((webhook) => ({
      id: `webhook-${webhook.id}`,
      at: webhook.receivedAt,
      icon: Webhook,
      title: `Webhook ${webhook.type}`,
      detail: webhook.error ? "Processing error recorded" : "Processed successfully",
      href: "/admin/system/webhooks",
    })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, 8)

  return (
    <AdminPage
      eyebrow="Live store data"
      title="Operations overview"
      description="The last 30 days compared with the previous 30 days. Every figure below is read from the store database on this request."
      actions={
        <>
          <span className="rounded-full bg-muted px-3 py-1.5 text-xs text-muted-foreground">Last 30 days</span>
          <Button size="sm" render={<Link href="/admin/orders" />}>
            Review orders
            <ArrowRight aria-hidden="true" />
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Paid revenue"
          value={formatMoney(revenueCents, "USD")}
          detail="Paid orders in the current window"
          deltaPercent={percentDelta(revenueCents, previousRevenueCents)}
          sparkline={revenueSeries}
          sparkId="revenue"
          href="/admin/orders"
        />
        <StatCard
          label="Orders placed"
          value={String(currentOrderCount)}
          detail="All statuses, current window"
          deltaPercent={percentDelta(currentOrderCount, previousOrderCount)}
          sparkline={orderSeriesValues}
          sparkId="orders"
          href="/admin/orders"
        />
        <StatCard
          label="Average order value"
          value={formatMoney(aovCents, "USD")}
          detail="Paid revenue ÷ paid orders"
          deltaPercent={percentDelta(aovCents, previousAovCents)}
          sparkline={aovSeries}
          sparkId="aov"
          href="/admin/orders"
        />
        <StatCard
          label="Refund rate"
          value={`${refundRate.toFixed(1)}%`}
          detail={`${currentRefundCount} refunded of ${currentOrderCount} orders`}
          deltaPercent={percentDelta(refundRate, previousRefundRate)}
          invertDelta
          sparkline={refundSeries}
          sparkId="refunds"
          href="/admin/returns"
        />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-start justify-between">
            <div>
              <CardTitle>Revenue by day</CardTitle>
              <p className="text-xs text-muted-foreground">Paid order totals, UTC days, last 30 days</p>
            </div>
            <span data-admin-number className="font-heading text-sm font-semibold">
              {formatMoney(revenueCents, "USD")}
            </span>
          </CardHeader>
          <CardContent>
            <BarChart data={chartData} height={200} color="var(--primary)" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Orders by status</CardTitle>
            <p className="text-xs text-muted-foreground">Current 30-day window</p>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {statusOrder.map((status) => {
                const count = statusCounts.get(status) ?? 0
                return (
                  <div key={status}>
                    <div className="flex items-center justify-between gap-2">
                      <StatusPill status={status} />
                      <span data-admin-number className="text-sm font-medium">{count}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary transition-[width]"
                        style={{ width: `${(count / funnelMax) * 100}%` }}
                      />
                    </div>
                  </div>
                )
              })}
              {unlistedStatusCount > 0 && (
                <div className="flex items-center justify-between border-t border-border pt-3 text-xs">
                  <span className="text-muted-foreground">Other statuses</span>
                  <span data-admin-number className="font-medium">{unlistedStatusCount}</span>
                </div>
              )}
              <div className="flex items-center justify-between border-t border-border pt-3 text-xs">
                <span className="text-muted-foreground">Total in window</span>
                <span data-admin-number className="font-semibold">{currentOrderCount}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card>
          <CardHeader className="flex-row items-start justify-between">
            <div>
              <CardTitle>Action needed</CardTitle>
              <p className="text-xs text-muted-foreground">Live queues across the console</p>
            </div>
            <Clock3 className="size-4 text-muted-foreground" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            {actionItems.length === 0 ? (
              <EmptyState
                icon={CheckCircle2}
                title="All clear"
                message="No returns, reviews, questions or stock issues are waiting right now."
              />
            ) : (
              <ul className="divide-y divide-border">
                {actionItems.map((item) => {
                  const Icon = item.icon
                  return (
                    <li key={item.label}>
                      <Link
                        href={item.href}
                        className="group flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-muted/60"
                      >
                        <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium">{item.label}</span>
                          <span className="block text-[11px] text-muted-foreground">{item.hint}</span>
                        </span>
                        <span data-admin-number className="font-heading text-sm font-semibold">{item.count}</span>
                        <ChevronRight className="size-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between">
            <div>
              <CardTitle>Top products</CardTitle>
              <p className="text-xs text-muted-foreground">Units sold, paid orders, last 30 days</p>
            </div>
            <Package className="size-4 text-muted-foreground" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            {topItems.length === 0 ? (
              <EmptyState
                icon={Package}
                title="No paid sales yet"
                message="Product rankings appear after the first paid order in this window."
              />
            ) : (
              <ol className="space-y-3">
                {topItems.map((item, index) => {
                  const product = item.productId ? topProductMap.get(item.productId) : undefined
                  const units = item._sum.quantity ?? 0
                  const maxUnits = Math.max(1, ...topItems.map((entry) => entry._sum.quantity ?? 0))
                  return (
                    <li key={`${item.productId ?? "unknown"}-${index}`} className="flex items-center gap-3">
                      <span data-admin-number className="w-4 shrink-0 text-xs text-muted-foreground">{index + 1}</span>
                      {product?.image?.startsWith("http") ? (
                        <Image
                          src={product.image}
                          alt=""
                          width={36}
                          height={36}
                          className="size-9 shrink-0 rounded-lg object-cover ring-1 ring-foreground/10"
                        />
                      ) : (
                        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-[11px] font-semibold">
                          {item.name.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        {product ? (
                          <Link href={`/products/${product.slug}`} className="block truncate text-sm font-medium hover:underline">
                            {item.name}
                          </Link>
                        ) : (
                          <p className="truncate text-sm font-medium">{item.name}</p>
                        )}
                        <p className="truncate font-mono text-[10px] text-muted-foreground">{product?.sku ?? "Archived product"}</p>
                        <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted">
                          <div className="h-full rounded-full bg-chart-2" style={{ width: `${(units / maxUnits) * 100}%` }} />
                        </div>
                      </div>
                      <span data-admin-number className="shrink-0 text-sm font-semibold">{units}</span>
                    </li>
                  )
                })}
              </ol>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between">
            <div>
              <CardTitle>Recent activity</CardTitle>
              <p className="text-xs text-muted-foreground">Newest events across the store</p>
            </div>
            <Link href="/admin/orders" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
              All orders
              <ArrowRight className="size-3" aria-hidden="true" />
            </Link>
          </CardHeader>
          <CardContent>
            {activities.length === 0 ? (
              <EmptyState
                icon={ClipboardList}
                title="Nothing has happened yet"
                message="Orders, returns, reviews and system events will appear here as they arrive."
              />
            ) : (
              <ul className="divide-y divide-border">
                {activities.map((activity) => {
                  const Icon = activity.icon
                  return (
                    <li key={activity.id}>
                      <Link href={activity.href} className="group flex items-start gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-muted/60">
                        <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{activity.title}</span>
                          <span className="block truncate text-[11px] text-muted-foreground">{activity.detail}</span>
                        </span>
                        <time dateTime={activity.at.toISOString()} className="shrink-0 text-[10px] text-muted-foreground">
                          {activity.at.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                        </time>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </AdminPage>
  )
}
