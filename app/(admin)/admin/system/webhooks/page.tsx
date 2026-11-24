import Link from "next/link"
import type { Prisma } from "@prisma/client"
import { Search, Webhook } from "lucide-react"

import { db } from "@/lib/db"
import { AdminPage } from "@/components/admin/admin-page"
import { EmptyState } from "@/components/admin/empty-state"
import { StatusPill } from "@/components/admin/status-pill"
import { WebhookEventDialog, type WebhookEventRow } from "@/components/admin/webhook-event-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

export const dynamic = "force-dynamic"

export default async function AdminWebhooksPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>
}) {
  const params = await searchParams
  const query = (params.q ?? "").trim().slice(0, 100)
  const where: Prisma.WebhookEventWhereInput = query
    ? { OR: [{ eventId: { contains: query } }, { type: { contains: query } }] }
    : {}

  const [events, total, failedCount] = await Promise.all([
    db.webhookEvent.findMany({
      where,
      orderBy: { receivedAt: "desc" },
      take: 100,
      select: { id: true, eventId: true, type: true, receivedAt: true, processedAt: true, error: true },
    }),
    db.webhookEvent.count({ where }),
    db.webhookEvent.count({ where: { error: { not: null } } }),
  ])

  const rows: WebhookEventRow[] = events.map((event) => ({
    id: event.id,
    eventId: event.eventId,
    type: event.type,
    receivedAt: event.receivedAt.toISOString(),
    processedAt: event.processedAt?.toISOString() ?? null,
    error: event.error,
  }))

  return (
    <AdminPage
      eyebrow="System"
      title="Webhooks"
      description="Stripe webhook events recorded by the payment handler. This page is read-only; there is no retry endpoint."
      actions={
        <span className="rounded-full bg-muted px-3 py-1.5 text-xs text-muted-foreground">
          {total} events · {failedCount} with errors
        </span>
      }
    >
      <form method="get" action="/admin/system/webhooks" className="mb-5 flex flex-wrap items-end gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <label className="min-w-64 flex-1">
          <span className="mb-1.5 block text-xs text-muted-foreground">Search event ID or type</span>
          <span className="relative block">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input name="q" defaultValue={query} placeholder="e.g. checkout.session.completed" className="pl-9" />
          </span>
        </label>
        <Button type="submit" size="sm">Search</Button>
        <Button variant="ghost" size="sm" render={<Link href="/admin/system/webhooks" />}>Clear</Button>
      </form>

      <section className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <h2 className="font-heading text-sm font-semibold">Received events</h2>
            <p className="text-xs text-muted-foreground">Most recent 100 of {total}</p>
          </div>
          <Webhook className="size-4 text-muted-foreground" aria-hidden="true" />
        </div>
        {rows.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={Webhook}
              title="No webhook events found"
              message="Stripe events appear here once the webhook endpoint receives and verifies a signed request."
              action={<Button size="sm" variant="outline" render={<Link href="/admin/system/webhooks" />}>Show all events</Button>}
            />
          </div>
        ) : (
          <Table data-admin-table>
            <caption className="sr-only">Stripe webhook events</caption>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Event ID</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Received</TableHead>
                <TableHead>Processed</TableHead>
                <TableHead>Result</TableHead>
                <TableHead className="text-right">Record</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((event) => (
                <TableRow key={event.id}>
                  <TableCell data-admin-mono className="max-w-48 truncate text-xs">{event.eventId}</TableCell>
                  <TableCell className="font-mono text-xs">{event.type}</TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    <time dateTime={event.receivedAt}>
                      {new Date(event.receivedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
                    </time>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {event.processedAt
                      ? new Date(event.processedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })
                      : "—"}
                  </TableCell>
                  <TableCell>
                    {event.error ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive" title={event.error}>
                        error recorded
                      </span>
                    ) : (
                      <StatusPill status={event.processedAt ? "processed" : "pending"} />
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <WebhookEventDialog event={event} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <p className="mt-4 text-xs text-muted-foreground">
        Failed events are recorded with an error string. Automated retry is not implemented in this API — re-deliver from Stripe after resolving the underlying issue.
      </p>
    </AdminPage>
  )
}
