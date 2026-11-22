import Link from "next/link"
import { db } from "@/lib/db"
import { Prisma } from "@prisma/client"
import { formatMoney } from "@/lib/money"
import { cn } from "@/lib/utils"
import { RmaActions } from "./rma-actions"

export const dynamic = "force-dynamic"

const STATUSES = ["all", "requested", "approved", "in_transit", "received", "refunded", "completed", "denied"] as const

interface RmaLine { name: string; quantity: number; reason: string; variantLabel?: string; exchangeToVariantId?: string }

export default async function AdminReturnsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status = "all" } = await searchParams
  const where = STATUSES.includes(status as (typeof STATUSES)[number]) && status !== "all" ? { status } : {}
  const rmas = await db.returnRequest.findMany({
    where: where as Prisma.ReturnRequestWhereInput,
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { order: { select: { id: true, orderNumber: true, status: true } } },
  })

  return (
    <div>
      <h2 className="text-lg font-semibold text-foreground">Returns & exchanges</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">
        Flow: approve (reserves exchange stock) → goods received (restocks) → complete (refund via Stripe when configured, exchange ships + FitOutcome logged).
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {STATUSES.map((s) => (
          <Link
            key={s}
            href={s === "all" ? "/admin/returns" : `/admin/returns?status=${s}`}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium capitalize transition-colors",
              status === s || (s === "all" && (!status || status === "all")) ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground",
            )}
          >
            {s.replace("_", " ")}
          </Link>
        ))}
      </div>

      <div className="mt-4 flex flex-col gap-3">
        {rmas.map((rma) => {
          const lines = (Array.isArray(rma.items) ? rma.items : []) as unknown as RmaLine[]
          return (
            <div key={rma.id} className="rounded-xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-foreground">{rma.rmaCode}</span>
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-primary">{rma.type}</span>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase text-muted-foreground">{rma.status.replace("_", " ")}</span>
                    {rma.reason === "doesnt-fit" && <span className="rounded-full bg-chart-4/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-chart-4">fit guarantee</span>}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Order{" "}
                    <Link href={`/admin/orders/${rma.order.id}`} className="font-medium text-primary hover:underline">{rma.order.orderNumber}</Link>
                    {" · "}{rma.email} · {rma.createdAt.toLocaleString()} · refund {formatMoney(rma.refundCents, "USD")}
                  </p>
                  <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                    {lines.map((l, i) => (
                      <li key={i}>· {l.name}{l.variantLabel ? ` (${l.variantLabel})` : ""} × {l.quantity}{l.exchangeToVariantId ? " → replacement reserved" : ""}</li>
                    ))}
                  </ul>
                  {rma.details && <p className="mt-2 line-clamp-2 text-xs italic text-muted-foreground">“{rma.details}”</p>}
                </div>
                <RmaActions rmaCode={rma.rmaCode} status={rma.status} />
              </div>
            </div>
          )
        })}
        {rmas.length === 0 && <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Nothing in this queue.</p>}
      </div>
    </div>
  )
}
