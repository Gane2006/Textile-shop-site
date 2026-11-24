import Link from "next/link"
import { MessageCircleQuestion, ShieldAlert, Star } from "lucide-react"

import { db } from "@/lib/db"
import { AdminPage } from "@/components/admin/admin-page"
import { EmptyState } from "@/components/admin/empty-state"
import { StatusPill } from "@/components/admin/status-pill"
import { Button } from "@/components/ui/button"
import { QuestionDraft } from "./question-draft"
import { ReviewModeration } from "./review-moderation"

export const dynamic = "force-dynamic"

const STATUSES = ["pending", "approved", "rejected"] as const

/** Non-blocking hint only — it never auto-rejects a review. */
function spamHint(title: string, body: string): string | null {
  const text = `${title} ${body}`
  const reasons: string[] = []
  if (/https?:\/\/|www\./i.test(text)) reasons.push("contains a link")
  if (/buy now|promo code|discount code|cheap|casino|viagra/i.test(text)) reasons.push("promotional wording")
  const letters = text.replace(/[^a-zA-Z]/g, "")
  if (letters.length > 20 && (letters.match(/[A-Z]/g)?.length ?? 0) / letters.length > 0.6) reasons.push("mostly capitals")
  if (/(.)\1{5,}/.test(text)) reasons.push("repeated characters")
  return reasons.length > 0 ? `Possible spam: ${reasons.join(", ")}` : null
}

export default async function AdminReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>
}) {
  const params = await searchParams
  const current = (STATUSES as readonly string[]).includes(params.status ?? "") ? params.status! : "pending"

  const [reviews, statusGroups, ratingGroups, ratingAgg, questions, unansweredCount, answeredCount] = await Promise.all([
    db.review.findMany({
      where: { status: current },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { product: { select: { name: true, slug: true } } },
    }),
    db.review.groupBy({ by: ["status"], _count: { _all: true } }),
    db.review.groupBy({ by: ["rating"], where: { status: "approved" }, _count: { _all: true } }),
    db.review.aggregate({ where: { status: "approved" }, _avg: { rating: true }, _count: { _all: true } }),
    db.question.findMany({
      where: { status: "approved", answer: null },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { product: { select: { name: true, slug: true } } },
    }),
    db.question.count({ where: { status: "approved", answer: null } }),
    db.question.count({ where: { status: "approved", answer: { not: null } } }),
  ])

  const statusCounts = new Map(statusGroups.map((group) => [group.status, group._count._all] as const))
  const ratingCounts = new Map(ratingGroups.map((group) => [group.rating, group._count._all] as const))
  const approvedCount = ratingAgg._count._all
  const maxRatingCount = Math.max(1, ...ratingCounts.values())

  return (
    <AdminPage
      eyebrow="Engagement"
      title="Reviews & Q&A"
      description="Moderate product reviews and work through unanswered customer questions. Pending reviews are first by default."
      actions={
        <span className="rounded-full bg-warning/20 px-3 py-1.5 text-xs font-medium text-warning-foreground">
          {statusCounts.get("pending") ?? 0} pending · {unansweredCount} unanswered
        </span>
      }
    >
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <div className="flex flex-wrap gap-2" aria-label="Filter reviews by status">
            {STATUSES.map((status) => (
              <Link
                key={status}
                href={`/admin/reviews?status=${status}`}
                aria-current={current === status ? "page" : undefined}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                  current === status
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {status}
                <span className="opacity-75">{statusCounts.get(status) ?? 0}</span>
              </Link>
            ))}
          </div>

          {reviews.length === 0 ? (
            <EmptyState
              icon={Star}
              title={`No ${current} reviews`}
              message="When shoppers submit reviews they appear here for moderation before going live."
            />
          ) : (
            <div className="space-y-3">
              {reviews.map((review) => {
                const hint = spamHint(review.title, review.body)
                return (
                  <article key={review.id} className="rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="flex items-center gap-0.5" aria-label={`${review.rating} out of 5 stars`}>
                            {Array.from({ length: 5 }).map((_, index) => (
                              <Star key={index} className={`size-3.5 ${index < review.rating ? "fill-warning text-warning" : "text-muted-foreground/40"}`} aria-hidden="true" />
                            ))}
                          </span>
                          <StatusPill status={review.status} />
                          {review.verifiedPurchase && (
                            <span className="rounded-full bg-success/15 px-2 py-0.5 text-[11px] font-medium text-success">Verified purchase</span>
                          )}
                          {hint && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-warning/20 px-2 py-0.5 text-[11px] font-medium text-warning-foreground" title={hint}>
                              <ShieldAlert className="size-3" aria-hidden="true" />
                              {hint}
                            </span>
                          )}
                        </div>
                        <h2 className="mt-2 font-heading text-sm font-semibold">{review.title || "(untitled review)"}</h2>
                        <p className="mt-1 text-sm text-muted-foreground">{review.body}</p>
                      </div>
                      <span data-admin-number className="shrink-0 text-[11px] text-muted-foreground">
                        {review.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                      </span>
                    </div>
                    <p className="mt-3 text-xs text-muted-foreground">
                      {review.author} ·{" "}
                      <Link href={`/products/${review.product.slug}`} className="font-medium text-primary hover:underline">
                        {review.product.name}
                      </Link>
                    </p>
                    <div className="mt-3 border-t border-border pt-3">
                      <ReviewModeration reviewId={review.id} status={review.status} />
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>

        <div className="space-y-5">
          <section className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
            <h2 className="font-heading text-sm font-semibold">Star distribution</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Approved reviews only · {approvedCount} total
              {ratingAgg._avg.rating !== null && ` · ${ratingAgg._avg.rating.toFixed(1)} average`}
            </p>
            <div className="mt-4 space-y-2.5">
              {[5, 4, 3, 2, 1].map((rating) => {
                const count = ratingCounts.get(rating) ?? 0
                return (
                  <div key={rating} className="flex items-center gap-2">
                    <span className="flex w-10 items-center gap-0.5 text-xs text-muted-foreground">
                      {rating}
                      <Star className="size-3 fill-warning text-warning" aria-hidden="true" />
                    </span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-warning" style={{ width: `${(count / maxRatingCount) * 100}%` }} />
                    </div>
                    <span data-admin-number className="w-6 text-right text-xs">{count}</span>
                  </div>
                )
              })}
            </div>
          </section>

          <section id="questions" className="scroll-mt-24 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
            <h2 className="font-heading text-sm font-semibold">Unanswered questions</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {unansweredCount} waiting · {answeredCount} already answered
            </p>
            {questions.length === 0 ? (
              <div className="mt-4">
                <EmptyState icon={MessageCircleQuestion} title="No open questions" message="Customer questions without an answer will appear here." />
              </div>
            ) : (
              <ul className="mt-4 space-y-4">
                {questions.map((question) => (
                  <li key={question.id} className="border-b border-border pb-4 last:border-0 last:pb-0">
                    <p className="text-sm font-medium">{question.question}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {question.author} ·{" "}
                      <Link href={`/products/${question.product.slug}`} className="text-primary hover:underline">
                        {question.product.name}
                      </Link>
                    </p>
                    <QuestionDraft author={question.author} question={question.question} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </AdminPage>
  )
}
