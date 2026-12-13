import Link from "next/link"
import Image from "next/image"

import type { Product } from "@/types"
import { PriceFromUsd } from "@/components/price"

const ugcEntries = [
  { imageId: "1509631179647-0177331693ae", productId: "prod-001", alt: "Customer wearing a relaxed linen shirt outdoors" },
  { imageId: "1483985988355-763728e1935b", productId: "prod-011", alt: "Customer styled in a silk wrap dress" },
  { imageId: "1515886657613-9f3515b0c78f", productId: "prod-022", alt: "Customer posing in classic leather court sneakers" },
  { imageId: "1490481651871-ab68de25d43d", productId: "prod-031", alt: "Customer carrying a structured leather tote" },
  { imageId: "1469334031218-e382a71b716b", productId: "prod-013", alt: "Customer wearing a pleated midi skirt" },
  { imageId: "1441984904996-e0b6ba687e04", productId: "prod-004", alt: "Customer in a heavyweight hoodie" },
]

export function UGCGrid({ products }: { products: Product[] }) {
  const items = ugcEntries.flatMap((entry) => {
    const product = products.find((item) => item.id === entry.productId)
    return product ? [{ ...entry, product }] : []
  })

  if (items.length === 0) return null

  return (
    <div>
      <p className="mb-6 max-w-2xl text-sm leading-relaxed text-muted-foreground">
        The Lakshimi Textiles edit — shop the pieces behind the looks. Tag{" "}
        <span className="font-medium text-foreground">@lakshimi</span> to be featured.
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {items.map(({ imageId, alt, product }) => (
          <Link
            key={imageId}
            href={`/products/${product.slug}`}
            className="group relative aspect-square overflow-hidden border border-rule bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <Image
              src={`https://images.unsplash.com/photo-${imageId}?w=800&h=800&fit=crop&auto=format&q=80`}
              alt={alt}
              fill
              sizes="(max-width: 640px) 50vw, 33vw"
              className="object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
            />
            <span className="absolute inset-x-0 bottom-0 translate-y-full bg-chalk/95 px-3 py-2 text-xs text-ink transition-transform duration-200 group-hover:translate-y-0 group-focus-visible:translate-y-0 motion-reduce:transition-none">
              <span className="block font-medium">{product.name}</span>
              <PriceFromUsd
                usd={product.salePrice ?? product.price}
                className="mt-0.5 block text-muted-foreground"
              />
            </span>
          </Link>
        ))}
      </div>
    </div>
  )
}
