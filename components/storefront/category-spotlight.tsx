import Image from "next/image"
import Link from "next/link"

import type { Category } from "@/types"
import { cn } from "@/lib/utils"
import { Reveal } from "@/components/storefront/reveal"

type SpotlightCategory = Pick<Category, "id" | "slug" | "name" | "image" | "description">

function CategoryCard({
  category,
  index,
  feature = false,
}: {
  category: SpotlightCategory
  index: number
  feature?: boolean
}) {
  const label = String(index + 1).padStart(2, "0")

  return (
    <Link
      href={`/categories/${category.slug}`}
      className={cn(
        "group flex flex-col rounded-none border border-rule bg-card transition-[box-shadow,border-color] duration-300 hover:border-foreground/30 hover:shadow-[0_12px_28px_-14px_rgba(36,36,36,0.45)] motion-reduce:transition-none dark:hover:shadow-[0_12px_28px_-14px_rgba(0,0,0,0.7)]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        feature && "min-h-full",
      )}
    >
      <div
        className={cn(
          "relative overflow-hidden bg-muted",
          feature ? "aspect-[4/5] lg:aspect-auto lg:min-h-[420px] lg:flex-1" : "aspect-[16/9]",
        )}
      >
        <Image
          src={category.image}
          alt={category.name}
          fill
          sizes={feature ? "(max-width: 1024px) 100vw, 50vw" : "(max-width: 1024px) 50vw, 25vw"}
          className="object-cover transition-transform duration-700 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
        />
        <span className="absolute left-3 top-3 bg-chalk px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums text-ink">
          {label}
        </span>
      </div>

      <div className="flex items-end justify-between gap-3 border-t border-rule px-4 py-3">
        <div className="min-w-0">
          <h3 className="font-heading text-lg font-semibold tracking-tight text-foreground sm:text-xl">
            {category.name}
          </h3>
          {category.description && (
            <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{category.description}</p>
          )}
        </div>
        <span className="shrink-0 font-nav text-sm font-medium text-foreground underline decoration-rule decoration-2 underline-offset-4 transition-colors group-hover:decoration-foreground">
          Shop
        </span>
      </div>
    </Link>
  )
}

export function CategorySpotlight({ categories }: { categories: SpotlightCategory[] }) {
  if (categories.length === 0) return null

  const [feature, ...rest] = categories

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className={cn("lg:col-span-2", rest.length === 0 && "lg:col-span-3")}>
        <Reveal className="h-full">
          <CategoryCard category={feature} index={0} feature />
        </Reveal>
      </div>
      {rest.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
          {rest.map((category, index) => (
            <Reveal key={category.id} className="h-full" delay={(index + 1) * 70}>
              <CategoryCard category={category} index={index + 1} />
            </Reveal>
          ))}
        </div>
      )}
    </div>
  )
}
