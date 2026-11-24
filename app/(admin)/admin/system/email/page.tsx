import Link from "next/link"
import { AlertCircle, Info, Mail } from "lucide-react"

import { db } from "@/lib/db"
import { AdminPage } from "@/components/admin/admin-page"
import { EmptyState } from "@/components/admin/empty-state"
import { StatusPill } from "@/components/admin/status-pill"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

export const dynamic = "force-dynamic"

const STATUSES = ["all", "queued", "sent", "failed"] as const

export default async function AdminEmailQueuePage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>
}) {
  const params = await searchParams
  const current = (STATUSES as readonly string[]).includes(params.status ?? "") ? params.status! : "all"

  const [emails, statusGroups] = await Promise.all([
    db.outboxEmail.findMany({
      where: current === "all" ? {} : { status: current },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { id: true, to: true, subject: true, status: true, error: true, createdAt: true, sentAt: true, text: true },
    }),
    db.outboxEmail.groupBy({ by: ["status"], _count: { _all: true } }),
  ])

  const statusCounts = new Map(statusGroups.map((group) => [group.status, group._count._all] as const))
  const sentCount = statusCounts.get("sent") ?? 0
  const failedCount = statusCounts.get("failed") ?? 0
  const queuedCount = statusCounts.get("queued") ?? 0

  return (
    <AdminPage
      eyebrow="System"
      title="Email Queue"
      description="Outbox records written by transactional email. Every count here comes from the OutboxEmail table."
      actions={
        <span className="rounded-full bg-muted px-3 py-1.5 text-xs text-muted-foreground">
          {queuedCount} queued · {sentCount} sent · {failedCount} failed
        </span>
      }
    >
      <div className="mb-4 flex flex-wrap gap-2" aria-label="Filter email queue">
        {STATUSES.map((status) => (
          <Link
            key={status}
            href={`/admin/system/email?status=${status}`}
            aria-current={current === status ? "page" : undefined}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
              current === status
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            {status} {status !== "all" && `(${statusCounts.get(status) ?? 0})`}
          </Link>
        ))}
      </div>

      <div className="mb-5 grid gap-3 rounded-xl border border-border bg-muted/30 p-4 text-xs text-muted-foreground sm:grid-cols-2">
        <p className="flex items-start gap-2">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          Retry is intentionally absent: this API has no admin email-retry endpoint. Failed messages need to be handled at the mail provider or by re-triggering the source event.
        </p>
        <p className="flex items-start gap-2">
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          {sentCount} delivered messages are eligible for purge, but no purge endpoint exists. Retention must be handled at the database/provider layer.
        </p>
      </div>

      <section className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <h2 className="font-heading text-sm font-semibold">Outbox messages</h2>
            <p className="text-xs text-muted-foreground">Most recent 100 · read-only</p>
          </div>
          <Mail className="size-4 text-muted-foreground" aria-hidden="true" />
        </div>
        {emails.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={Mail}
              title="No messages in this view"
              message="Transactional emails appear here when the mail provider is unavailable or when a message is queued for delivery."
              action={
                <Button size="sm" variant="outline" render={<Link href="/admin/system/email" />}>
                  Show all messages
                </Button>
              }
            />
          </div>
        ) : (
          <Table data-admin-table>
            <caption className="sr-only">Outbox email messages</caption>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Status</TableHead>
                <TableHead>Subject</TableHead>
                <TableHead>Recipient</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Sent</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {emails.map((email) => (
                <TableRow key={email.id}>
                  <TableCell><StatusPill status={email.status} /></TableCell>
                  <TableCell className="max-w-72">
                    <span className="block truncate font-medium">{email.subject}</span>
                    {email.error && <span className="block truncate text-[11px] text-destructive" title={email.error}>{email.error}</span>}
                    {email.text && (
                      <details className="mt-1 text-[11px] text-muted-foreground">
                        <summary className="w-fit cursor-pointer hover:text-foreground">Preview text</summary>
                        <pre className="mt-1 max-h-24 overflow-auto whitespace-pre-wrap font-sans">{email.text}</pre>
                      </details>
                    )}
                  </TableCell>
                  <TableCell className="max-w-48 truncate text-muted-foreground">{email.to}</TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    <time dateTime={email.createdAt.toISOString()}>
                      {email.createdAt.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
                    </time>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {email.sentAt ? (
                      <time dateTime={email.sentAt.toISOString()}>
                        {email.sentAt.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
                      </time>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </AdminPage>
  )
}
