import Link from "next/link"
import type { Prisma } from "@prisma/client"
import { AlertTriangle, ArrowUpRight, Clock3, Package, Search, Undo2 } from "lucide-react"

import { db } from "@/lib/db"
import { formatMoney } from "@/lib/money"
import { AdminPage } from "@/components/admin/admin-page"
import { EmptyState } from "@/components/admin/empty-state"
import { StatusPill } from "@/components/admin/status-pill"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { RmaActions } from "./rma-actions"

export const dynamic = "force-dynamic"

const STATUSES = ["all", "requested", "approved", "in_transit", "received", "refunded", "denied", "completed"] as const
const SLA_MS = 48 * 3_600_000

/** Request-scoped clock helper: the page is force-dynamic, so this is computed once per render. */
function slaCutoffDate(): Date {
  return new Date(Date.now() - SLA_MS)
}

type RmaLine = {
  name: string
  quantity: number
  reason: string
  variantLabel?: string
  productId?: string | null
  exchangeToVariantId?: string
}

function linesOf(value: unknown): RmaLine[] {
  return (Array.isArray(value) ? value : []) as RmaLine[]
}

export default async function AdminReturnsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>
}) {
  const params = await searchParams
  const current = (STATUSES as readonly string[]).includes(params.status ?? "") ? params.status! : "all"
  const query = (params.q ?? "").trim().slice(0, 100)
  const slaCutoff = slaCutoffDate()

  const where: Prisma.ReturnRequestWhereInput = {}
  if (current !== "all") where.status = current
  if (query) {
    where.OR = [
      { rmaCode: { contains: query } },
      { email: { contains: query } },
      { order: { is: { orderNumber: { contains: query } } } },
    ]
  }

  const [rmas, statusGroups, overdueCount] = await Promise.all([
    db.returnRequest.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        order: { select: { id: true, orderNumber: true, status: true, paymentStatus: true, fitGuarantee: true, currency: true } },
      },
    }),
    db.returnRequest.groupBy({ by: ["status"], _count: { _all: true } }),
    db.returnRequest.count({ where: { status: "requested", createdAt: { lt: slaCutoff } } }),
  ])

  const productIds = [
    ...new Set(
      rmas.flatMap((rma) =>
        linesOf(rma.items)
          .map((line) => line.productId)
          .filter((id): id is string => Boolean(id)),
      ),
    ),
  ]
  const [fitGroups, products] = await Promise.all([
    productIds.length
      ? db.fitOutcome.groupBy({
          by: ["productId", "size", "result"],
          where: { productId: { in: productIds } },
          _count: { _all: true },
        })
      : Promise.resolve([]),
    productIds.length
      ? db.product.findMany({ where: { id: { in: productIds } }, select: { id: true, slug: true, name: true } })
      : Promise.resolve([]),
  ])

  const fitMap = new Map<string, Array<{ result: string; count: number }>>()
  for (const group of fitGroups) {
    const key = `${group.productId}|${group.size}`
    fitMap.set(key, [...(fitMap.get(key) ?? []), { result: group.result, count: group._count._all }])
  }
  const productMap = new Map(products.map((product) => [product.id, product] as const))
  const statusCounts = new Map(statusGroups.map((group) => [group.status, group._count._all] as const))
  const allCount = statusGroups.reduce((sum, group) => sum + group._count._all, 0)

  return (
    <AdminPage
      eyebrow="Commerce"
      title="Returns & Exchanges"
      description="Review RMAs, act on the 48-hour SLA and see the fit signal recorded from completed exchanges."
      actions={
        overdueCount > 0 ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-warning/20 px-3 py-1.5 text-xs font-medium text-warning-foreground">
            <AlertTriangle className="size-3.5" aria-hidden="true" />
            {overdueCount} over SLA
          </span>
        ) : (
          <span className="rounded-full bg-success/15 px-3 py-1.5 text-xs font-medium text-success">SLA clear</span>
        )
      }
    >
      <div className="mb-4 flex flex-wrap gap-2" aria-label="Filter by return status">
        {[{ status: "all", count: allCount }, ...STATUSES.slice(1).map((status) => ({ status, count: statusCounts.get(status) ?? 0 }))].map((chip) => (
          <Link
            key={chip.status}
            href={`/admin/returns?status=${chip.status}`}
            aria-current={current === chip.status ? "page" : undefined}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
              current === chip.status
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            {chip.status.replaceAll("_", " ")}
            <span className="opacity-75">{chip.count}</span>
          </Link>
        ))}
      </div>

      <form method="get" action="/admin/returns" className="mb-5 flex flex-wrap items-end gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <input type="hidden" name="status" value={current} />
        <label className="min-w-56 flex-1">
          <span className="mb-1.5 block text-xs text-muted-foreground">Search RMA, email or order number</span>
          <span className="relative block">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input name="q" defaultValue={query} placeholder="e.g. RMA-DEMO01" className="pl-9" />
          </span>
        </label>
        <Button type="submit" size="sm">Search</Button>
        <Button variant="ghost" size="sm" render={<Link href="/admin/returns" />}>Clear</Button>
      </form>

      {rmas.length === 0 ? (
        <EmptyState
          icon={Undo2}
          title="No returns in this queue"
          message="Try another status or clear the search to see all return requests."
          action={<Button size="sm" variant="outline" render={<Link href="/admin/returns" />}>Show all returns</Button>}
        />
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {rmas.map((rma) => {
            const lines = linesOf(rma.items)
            const overdue = rma.status === "requested" && rma.createdAt < slaCutoff
            const currency = rma.order?.currency ?? "USD"
            return (
              <article key={rma.id} className="rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 data-admin-mono className="font-heading text-base font-semibold">{rma.rmaCode}</h2>
                      <StatusPill status={rma.status} />
                      <StatusPill status={rma.type} label={rma.type} />
                      {rma.order?.fitGuarantee && rma.reason === "doesnt-fit" && (
                        <span className="rounded-full bg-chart-2/15 px-2 py-0.5 text-[11px] font-medium text-chart-2">Fit guarantee</span>
                      )}
                      {overdue && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-warning/20 px-2 py-0.5 text-[11px] font-medium text-warning-foreground">
                          <Clock3 className="size-3" aria-hidden="true" />
                          Over 48h SLA
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Opened <time dateTime={rma.createdAt.toISOString()}>{rma.createdAt.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}</time>
                      {' · '}{rma.email}
                    </p>
                    <p className="mt-1 flex items-center gap-1 text-xs">
                      <Link href={`/admin/orders/${rma.orderId}`} data-admin-mono className="font-medium text-primary hover:underline">
                        {rma.order?.orderNumber ?? rma.orderId}
                      </Link>
                      <ArrowUpRight className="size-3 text-muted-foreground" aria-hidden="true" />
                      {rma.order && <StatusPill status={rma.order.status} />}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">Refund</p>
                    <p data-admin-number className="font-heading text-lg font-semibold">{formatMoney(rma.refundCents, currency)}</p>
                    <p data-admin-mono className="text-[10px] text-muted-foreground">{rma.refundCents} cents · {rma.refundMethod}</p>
                  </div>
                </div>

                <div className="mt-4 rounded-lg bg-muted/40 p-3">
                  <p className="text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                    Reason: {rma.reason.replaceAll("-", " ")}
                  </p>
                  {rma.details && <p className="mt-1 text-xs text-muted-foreground">{rma.details}</p>}
                  <ul className="mt-2 divide-y divide-border">
                    {lines.map((line, index) => {
                      const signals = fitMap.get(`${line.productId ?? ""}|${line.variantLabel ?? ""}`) ?? []
                      const product = line.productId ? productMap.get(line.productId) : undefined
                      return (
                        <li key={`${line.name}-${index}`} className="py-2 first:pt-0 last:pb-0">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <span className="text-sm font-medium">{line.name}</span>
                            <span data-admin-number className="text-xs text-muted-foreground">×{line.quantity}</span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {line.reason}
                            {line.variantLabel ? ` · ${line.variantLabel}` : ""}
                            {line.exchangeToVariantId ? ` → exchange ${line.exchangeToVariantId}` : ""}
                          </p>
                          {line.productId && (
                            <p className="mt-1 text-[11px]">
                              <span className="text-muted-foreground">Fit signal: </span>
                              {signals.length === 0 ? (
                                <span className="text-muted-foreground">no outcomes recorded for this size</span>
                              ) : (
                                <span className="inline-flex flex-wrap items-center gap-2">
                                  {signals.map((signal) => (
                                    <span key={signal.result} className="rounded-full bg-muted px-2 py-0.5">
                                      <span data-admin-number className="font-semibold">{signal.count}</span>{" "}
                                      {signal.result.replaceAll("_", " ")}
                                    </span>
                                  ))}
                                  {product && (
                                    <Link href={`/products/${product.slug}`} className="text-primary hover:underline">
                                      View product
                                    </Link>
                                  )}
                                </span>
                              )}
                            </p>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                  {lines.length === 0 && (
                    <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
                      <Package className="size-3" aria-hidden="true" />
                      No line items were stored on this request.
                    </p>
                  )}
                </div>

                <RmaActions
                  rmaCode={rma.rmaCode}
                  status={rma.status}
                  lines={lines.map((line) => ({ name: line.name, quantity: line.quantity, reason: line.reason }))}
                  refundCents={rma.refundCents}
                  currency={currency}
                />
              </article>
            )
          })}
        </div>
      )}
    </AdminPage>
  )
}
