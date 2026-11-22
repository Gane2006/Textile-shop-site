import Link from "next/link"
import { db } from "@/lib/db"
import { cn } from "@/lib/utils"
import { Star } from "lucide-react"
import { ReviewModeration } from "./review-moderation"

export const dynamic = "force-dynamic"

const STATUSES = ["pending", "approved", "rejected"] as const

export default async function AdminReviewsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status = "pending" } = await searchParams
  const current = (STATUSES as readonly string[]).includes(status) ? (status as (typeof STATUSES)[number]) : "pending"
  const reviews = await db.review.findMany({
    where: { status: current },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { product: { select: { name: true, slug: true } } },
  })

  return (
    <div>
      <h2 className="text-lg font-semibold text-foreground">Review moderation</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">New reviews land in the pending queue. Approving publishes them on the product page immediately.</p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {STATUSES.map((s) => (
          <Link
            key={s}
            href={`/admin/reviews?status=${s}`}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium capitalize transition-colors",
              current === s ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground",
            )}
          >
            {s}
          </Link>
        ))}
      </div>

      <div className="mt-4 flex flex-col gap-3">
        {reviews.map((review) => (
          <div key={review.id} className="rounded-xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex items-center gap-1 text-sm font-semibold text-foreground">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} className={cn("size-3.5", i < review.rating ? "fill-chart-4 text-chart-4" : "text-muted-foreground/40")} />
                    ))}
                  </span>
                  {review.verifiedPurchase && <span className="rounded-full bg-chart-2/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-chart-2">verified purchase</span>}
                </div>
                <p className="mt-1 text-sm font-semibold text-foreground">{review.title || "(no title)"}</p>
                <p className="mt-0.5 whitespace-pre-line text-sm text-muted-foreground">{review.body}</p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {review.author} · <Link href={`/products/${review.product.slug}`} className="text-primary hover:underline">{review.product.name}</Link> · {review.createdAt.toLocaleString()}
                </p>
              </div>
              <ReviewModeration reviewId={review.id} status={review.status} />
            </div>
          </div>
        ))}
        {reviews.length === 0 && <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Nothing in the {current} queue.</p>}
      </div>
    </div>
  )
}
