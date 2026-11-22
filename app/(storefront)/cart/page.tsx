import type { Metadata } from "next"
import { getCartSnapshot } from "@/lib/cart"
import { getRecommendations } from "@/lib/repositories/catalog"
import { CartView } from "@/components/storefront/cart-view"

export const dynamic = "force-dynamic"
export const metadata: Metadata = {
  title: "Your Cart",
  description: "Review your cart, apply promo codes and check out securely.",
  robots: { index: false },
}

export default async function CartPage() {
  const snapshot = await getCartSnapshot()
  const productIds = snapshot.items.map((i) => i.productId)
  const recommendations = await getRecommendations(productIds, 8).catch(() => [])
  return <CartView recommendations={recommendations} />
}
