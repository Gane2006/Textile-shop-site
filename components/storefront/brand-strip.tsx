import Link from "next/link"

const brands = [
  "Maison Lune",
  "Henwick & Co",
  "Stride Republic",
  "Noma Studio",
  "Lakshimi Textiles Essentials",
  "Alto Leather",
  "Thread & Bone",
  "Solace",
]

export function BrandStrip() {
  return (
    <div className="flex flex-wrap gap-2">
      {brands.map((brand) => (
        <Link
          key={brand}
          href={`/products?brand=${encodeURIComponent(brand)}`}
          className="inline-flex min-h-11 items-center border border-rule bg-card px-3 text-sm font-medium text-foreground/80 transition-colors hover:border-foreground/40 hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          {brand}
        </Link>
      ))}
    </div>
  )
}
