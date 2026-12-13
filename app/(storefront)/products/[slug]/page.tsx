import Link from "next/link"
import { notFound } from "next/navigation"
import type { Metadata } from "next"
import { ProductGallery } from "@/components/storefront/product-gallery"
import { ProductTabs } from "@/components/storefront/product-tabs"
import { ProductCard } from "@/components/storefront/product-card"
import { ShareButton } from "@/components/storefront/share-button"
import { PdpRecentlyViewed } from "@/components/storefront/pdp-recently-viewed"
import { FrequentlyBoughtTogether } from "@/components/storefront/frequently-bought-together"
import { PdpClient } from "@/components/storefront/pdp-client"
import { ReviewSnapshot } from "@/components/storefront/review-snapshot"
import { usdCentsToInrCents } from "@/lib/money"
import { Star, StarHalf } from "lucide-react"
import {
  getProductBySlug,
  getApprovedReviews,
  getApprovedQuestions,
  getBundleCompanions,
  getRelatedProducts,
} from "@/lib/repositories/catalog"

interface ProductDetailPageProps {
  params: Promise<{ slug: string }>
}

// Always render from the live catalogue so stock/price/status changes made in
// Telegram or the admin dashboard are reflected immediately.
export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: ProductDetailPageProps): Promise<Metadata> {
  const { slug } = await params
  const product = await getProductBySlug(slug).catch(() => null)
  // Throw notFound() here too so unpublished/unknown slugs get a real 404
  // status instead of a streamed 200 page with "not found" content.
  if (!product) notFound()
  const price = usdCentsToInrCents(Math.round((product.salePrice ?? product.price) * 100)) / 100
  return {
    title: product.name,
    description: product.description,
    openGraph: {
      title: `${product.name} — Lakshimi Textiles`,
      description: product.description,
      images: product.images.slice(0, 1),
    },
    other: {
      "product:price:amount": String(price),
      "product:price:currency": "INR",
    },
  }
}

export default async function ProductDetailPage({ params }: ProductDetailPageProps) {
  const { slug } = await params
  const product = await getProductBySlug(slug)
  if (!product) notFound()

  const [productReviews, questions, companionProducts, relatedProducts] = await Promise.all([
    getApprovedReviews(product.id).catch(() => []),
    getApprovedQuestions(product.id).catch(() => []),
    getBundleCompanions(product.id).catch(() => []),
    getRelatedProducts(product.id, product.categorySlug, 4).catch(() => []),
  ])

  const fullStars = Math.floor(product.rating)
  const hasHalf = product.rating - fullStars >= 0.25 && product.rating - fullStars < 0.75

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    image: product.images,
    description: product.description,
    sku: product.sku,
    brand: { "@type": "Brand", name: product.brand },
    aggregateRating: product.reviewCount > 0
      ? { "@type": "AggregateRating", ratingValue: product.rating, reviewCount: product.reviewCount }
      : undefined,
    offers: {
      "@type": "Offer",
      price: (usdCentsToInrCents(Math.round((product.salePrice ?? product.price) * 100)) / 100).toFixed(2),
      priceCurrency: "INR",
      availability: product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
    },
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\u003c") }} />
      <nav className="mb-6 text-sm text-muted-foreground" aria-label="Breadcrumb">
        <ol className="flex items-center gap-1.5">
          <li><Link href="/" className="hover:text-foreground transition-colors">Home</Link></li>
          <li aria-hidden>/</li>
          <li><Link href="/products" className="hover:text-foreground transition-colors">Products</Link></li>
          <li aria-hidden>/</li>
          <li><Link href={`/categories/${product.categorySlug}`} className="hover:text-foreground transition-colors">{product.category}</Link></li>
          <li aria-hidden>/</li>
          <li className="text-foreground font-medium">{product.name}</li>
        </ol>
      </nav>

      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <ProductGallery images={product.images} />
        </div>

        <div className="flex flex-col gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-heading text-2xl font-bold text-foreground sm:text-3xl">{product.name}</h1>
              <ShareButton title={product.name} />
            </div>
            <p className="text-sm text-muted-foreground mt-1">{product.brand}</p>
          </div>

          {/* Rating */}
          <div className="flex items-center gap-2">
            <div className="flex items-center" aria-label={`${product.rating} out of 5 stars`}>
              {Array.from({ length: fullStars }, (_, i) => (
                <Star key={`full-${i}`} className="size-4 fill-warning text-warning" />
              ))}
              {hasHalf && <StarHalf className="size-4 fill-warning text-warning" />}
              {Array.from({ length: 5 - fullStars - (hasHalf ? 1 : 0) }, (_, i) => (
                <Star key={`empty-${i}`} className="size-4 fill-muted text-muted" />
              ))}
            </div>
            <Link href="#reviews" className="text-sm text-muted-foreground hover:underline">
              {product.reviewCount.toLocaleString()} reviews
            </Link>
          </div>

          <PdpClient product={product} />
        </div>
      </div>

      <div className="mt-8 sm:mt-12" id="reviews">
        <ReviewSnapshot product={product} reviews={productReviews} />
      </div>

      <div className="mt-12 sm:mt-16" id="product-tabs">
        <ProductTabs product={product} specs={product.specs} reviews={productReviews} questions={questions} />
      </div>

      {companionProducts.length > 0 && (
        <div className="mt-12 sm:mt-16">
          <FrequentlyBoughtTogether mainProduct={product} companions={companionProducts} />
        </div>
      )}

      {relatedProducts.length > 0 && (
        <div className="mt-12 sm:mt-16">
          <h2 className="mb-6 text-xl font-bold text-foreground sm:text-2xl">You May Also Like</h2>
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
            {relatedProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </div>
      )}

      <PdpRecentlyViewed product={product} />

      {product.stock > 0 && <div className="h-20 md:hidden" />}
    </div>
  )
}
