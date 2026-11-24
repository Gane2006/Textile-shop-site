import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { listActiveProducts, listCategories } from "@/lib/repositories/catalog"
import { CatalogBrowser } from "@/components/storefront/catalog-browser"

export const revalidate = 300 // ISR

interface CategoryPageProps {
  params: Promise<{ slug: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

async function getCategory(slug: string) {
  const categories = await listCategories()
  return categories.find((c) => c.slug === slug) ?? null
}

export async function generateStaticParams() {
  const categories = await listCategories().catch(() => [])
  return categories.map((c) => ({ slug: c.slug }))
}

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const { slug } = await params
  const category = await getCategory(slug).catch(() => null)
  if (!category) return { title: "Category" }
  return {
    title: category.name,
    description: category.description,
    openGraph: { title: `${category.name} — Lakshimi Textiles`, description: category.description },
  }
}

export default async function CategoryPage({ params, searchParams }: CategoryPageProps) {
  const [{ slug }, paramsQ] = await Promise.all([params, searchParams])
  const [category, allProducts] = await Promise.all([
    getCategory(slug),
    listActiveProducts(),
  ])
  if (!category) notFound()

  const categoryProducts = allProducts.filter(
    (p) => p.categorySlug === category.slug && p.status === "active"
  )

  // Subcategory chips deep-link into the URL contract (`sub` param) — the
  // CatalogBrowser applies them server-side, same as the PLP.
  return (
    <div className="animate-fade-in">
      {/* Breadcrumb + header above the shared browser */}
      <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
        <nav className="text-sm text-muted-foreground" aria-label="Breadcrumb">
          <ol className="flex items-center gap-1.5">
            <li><Link href="/" className="hover:text-foreground">Home</Link></li>
            <li aria-hidden>/</li>
            <li><Link href="/products" className="hover:text-foreground">Products</Link></li>
            <li aria-hidden>/</li>
            <li className="text-foreground">{category.name}</li>
          </ol>
        </nav>
      </div>
      <CatalogBrowser
        products={categoryProducts}
        title={category.name}
        subtitle={category.description}
        searchParams={paramsQ}
        headerAction={
          category.subcategories.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {category.subcategories.map((sub) => (
                <Link
                  key={sub.slug}
                  href={`/categories/${slug}?sub=${sub.slug}`}
                  className="rounded-full border border-border px-3 py-1 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  {sub.name}
                </Link>
              ))}
            </div>
          ) : undefined
        }
      />
    </div>
  )
}
