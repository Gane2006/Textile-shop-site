import Image from "next/image"
import Link from "next/link"
import { ArrowRight } from "lucide-react"

import type { Category } from "@/types"
import { cn } from "@/lib/utils"
import { Reveal } from "@/components/storefront/reveal"

type SpotlightCategory = Pick<Category, "id" | "slug" | "name" | "image" | "description">

function CategoryCard({
  category,
}: {
  category: SpotlightCategory
}) {
  return (
    <Link
      href={`/categories/${category.slug}`}
      className={cn(
        "storefront-card group relative flex flex-col overflow-hidden rounded-lg border border-rule bg-card",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
      )}
    >
      <div className="relative aspect-[4/5] w-full overflow-hidden bg-muted">
        <Image
          src={category.image}
          alt={category.name}
          fill
          loading="lazy"
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
          className="object-cover transition-transform duration-500 ease-out group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent transition-opacity duration-300 group-hover:from-black/80"
        />
        <div className="absolute inset-x-0 bottom-0 p-4 text-white">
          <h3 className="font-heading text-lg font-semibold tracking-tight sm:text-xl">
            {category.name}
          </h3>
          {category.description && (
            <p className="mt-0.5 line-clamp-1 text-xs text-white/80">
              {category.description}
            </p>
          )}
          <span className="mt-2 inline-flex items-center gap-1 font-nav text-xs font-medium text-gold transition-transform duration-200 group-hover:translate-x-0.5">
            Explore
            <ArrowRight className="size-3" aria-hidden="true" />
          </span>
        </div>
      </div>
    </Link>
  )
}

export function CategorySpotlight({ categories }: { categories: SpotlightCategory[] }) {
  if (categories.length === 0) return null

  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-3",
        categories.length >= 5 ? "lg:grid-cols-5" : "lg:grid-cols-4",
      )}
    >
      {categories.map((category, index) => (
        <Reveal key={category.id} className="h-full" delay={index * 60}>
          <CategoryCard category={category} />
        </Reveal>
      ))}
    </div>
  )
}
