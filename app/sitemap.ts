import type { MetadataRoute } from "next"
import { listActiveProducts, listCategories } from "@/lib/repositories/catalog"

export const revalidate = 3600

const STATIC_PAGES: Array<{ path: string; priority: number; changeFrequency: "weekly" | "monthly" | "daily" }> = [
  { path: "", priority: 1.0, changeFrequency: "daily" },
  { path: "/products", priority: 0.9, changeFrequency: "daily" },
  { path: "/shipping", priority: 0.3, changeFrequency: "monthly" },
  { path: "/track-order", priority: 0.4, changeFrequency: "monthly" },
  { path: "/returns", priority: 0.3, changeFrequency: "monthly" },
  { path: "/fit-passport", priority: 0.6, changeFrequency: "monthly" },
  { path: "/fit-guarantee", priority: 0.6, changeFrequency: "monthly" },
  { path: "/about", priority: 0.3, changeFrequency: "monthly" },
  { path: "/sustainability", priority: 0.3, changeFrequency: "monthly" },
  { path: "/contact", priority: 0.4, changeFrequency: "monthly" },
  { path: "/privacy", priority: 0.2, changeFrequency: "monthly" },
  { path: "/terms", priority: 0.2, changeFrequency: "monthly" },
]

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"
  const [products, categories] = await Promise.all([
    listActiveProducts().catch(() => []),
    listCategories().catch(() => []),
  ])

  const entries: MetadataRoute.Sitemap = STATIC_PAGES.map((p) => ({
    url: `${base}${p.path}`,
    lastModified: new Date(),
    changeFrequency: p.changeFrequency,
    priority: p.priority,
  }))

  for (const category of categories) {
    entries.push({ url: `${base}/categories/${category.slug}`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.7 })
  }
  for (const product of products) {
    entries.push({ url: `${base}/products/${product.slug}`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.8 })
  }
  return entries
}
