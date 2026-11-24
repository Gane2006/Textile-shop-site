import Link from "next/link"
import { Download, MailCheck, Newspaper, UserMinus } from "lucide-react"

import { db } from "@/lib/db"
import { AdminPage } from "@/components/admin/admin-page"
import { EmptyState } from "@/components/admin/empty-state"
import { Sparkline } from "@/components/admin/sparkline"
import { StatCard } from "@/components/admin/stat-card"
import { StatusPill } from "@/components/admin/status-pill"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

export const dynamic = "force-dynamic"

const DAY_MS = 86_400_000
const dayKey = (date: Date) => date.toISOString().slice(0, 10)
const FILTERS = ["all", "active", "unsubscribed"] as const

export default async function AdminNewsletterPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>
}) {
  const params = await searchParams
  const current = (FILTERS as readonly string[]).includes(params.status ?? "") ? params.status! : "all"
  const now = new Date()
  const since30 = new Date(now.getTime() - 30 * DAY_MS)
  const since60 = new Date(now.getTime() - 60 * DAY_MS)

  const [total, active, unsubscribed, last30, previous30, signups, subscribers] = await Promise.all([
    db.newsletterSubscriber.count(),
    db.newsletterSubscriber.count({ where: { marketingOptIn: true } }),
    db.newsletterSubscriber.count({ where: { marketingOptIn: false } }),
    db.newsletterSubscriber.count({ where: { createdAt: { gte: since30 } } }),
    db.newsletterSubscriber.count({ where: { createdAt: { gte: since60, lt: since30 } } }),
    db.newsletterSubscriber.findMany({
      where: { createdAt: { gte: since60 } },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true },
    }),
    db.newsletterSubscriber.findMany({
      where: current === "active" ? { marketingOptIn: true } : current === "unsubscribed" ? { marketingOptIn: false } : {},
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, email: true, marketingOptIn: true, createdAt: true },
    }),
  ])

  const buckets = new Map<string, number>()
  for (let index = 0; index < 30; index++) {
    buckets.set(dayKey(new Date(since30.getTime() + index * DAY_MS)), 0)
  }
  for (const signup of signups) {
    const key = dayKey(signup.createdAt)
    buckets.set(key, (buckets.get(key) ?? 0) + 1)
  }
  const spark = [...buckets.values()]
  const growthPercent = previous30 > 0 ? ((last30 - previous30) / previous30) * 100 : last30 > 0 ? 100 : 0

  return (
    <AdminPage
      eyebrow="Engagement"
      title="Newsletter"
      description="Signup totals and recent subscribers. This panel is read-only and honours every unsubscribe flag."
      actions={
        <Button
          variant="outline"
          size="sm"
          render={<Link href={`/api/admin/newsletter/export${current === "all" ? "" : `?status=${current}`}`} />}
        >
          <Download aria-hidden="true" />
          Export CSV
        </Button>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total subscribers" value={String(total)} detail="All records, including unsubscribed" sparkId="newsletter-total" sparkline={spark} />
        <StatCard label="Active" value={String(active)} detail="Currently opted in" sparkId="newsletter-active" />
        <StatCard label="New in 30 days" value={String(last30)} detail={`${previous30} in the prior 30 days`} sparkId="newsletter-new" sparkline={spark} />
        <StatCard
          label="30-day growth"
          value={`${growthPercent >= 0 ? "+" : ""}${growthPercent.toFixed(1)}%`}
          deltaPercent={growthPercent}
          detail="Signup count vs previous 30 days"
          sparkId="newsletter-growth"
        />
      </div>

      <div className="mt-5 flex flex-wrap gap-2" aria-label="Filter subscribers">
        {FILTERS.map((filter) => (
          <Link
            key={filter}
            href={`/admin/newsletter?status=${filter}`}
            aria-current={current === filter ? "page" : undefined}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
              current === filter
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            {filter} {filter === "unsubscribed" ? `(${unsubscribed})` : filter === "active" ? `(${active})` : ""}
          </Link>
        ))}
      </div>

      <section className="mt-5 overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <h2 className="font-heading text-sm font-semibold">Latest subscribers</h2>
            <p className="text-xs text-muted-foreground">Up to 50 most recent · read-only</p>
          </div>
          <Newspaper className="size-4 text-muted-foreground" aria-hidden="true" />
        </div>
        {subscribers.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={MailCheck}
              title="No subscribers in this view"
              message="Newsletter signups from the storefront will appear here. Unsubscribed addresses stay recorded but never receive mail."
            />
          </div>
        ) : (
          <Table data-admin-table>
            <caption className="sr-only">Recent newsletter subscribers</caption>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Email</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Subscribed</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {subscribers.map((subscriber) => (
                <TableRow key={subscriber.id}>
                  <TableCell className="font-medium">{subscriber.email}</TableCell>
                  <TableCell>
                    {subscriber.marketingOptIn ? (
                      <StatusPill status="active" label="subscribed" />
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                        <UserMinus className="size-3" aria-hidden="true" />
                        unsubscribed
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    <time dateTime={subscriber.createdAt.toISOString()}>
                      {subscriber.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                    </time>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
        <Sparkline values={spark} id="newsletter-footer" className="hidden sm:block" />
        Daily signups for the last 30 days. No subscribe or unsubscribe action is exposed here; shoppers manage consent on the storefront.
      </p>
    </AdminPage>
  )
}
