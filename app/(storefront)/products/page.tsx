import type { Metadata } from "next"
import { CatalogBrowser } from "@/components/storefront/catalog-browser"
import { listActiveProducts } from "@/lib/repositories/catalog"

export const metadata: Metadata = {
  title: "All Products",
  description: "Browse the full Lakshimi Textiles catalog — apparel, footwear and accessories with live stock and fit guidance.",
}

interface ProductsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function ProductsPage({ searchParams }: ProductsPageProps) {
  const [products, params] = await Promise.all([listActiveProducts(), searchParams])
  return <CatalogBrowser products={products} title="All Products" searchParams={params} />
}
