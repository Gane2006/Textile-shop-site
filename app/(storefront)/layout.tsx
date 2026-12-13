import { TooltipProvider } from "@/components/ui/tooltip"
import { StoreHeader } from "@/components/layout/store-header"
import { StoreFooter } from "@/components/layout/store-footer"
import { BackToTop } from "@/components/layout/back-to-top"
import { ScrollProgress } from "@/components/layout/scroll-progress"
import { listCategories } from "@/lib/repositories/catalog"
import { CartProvider } from "@/context/cart-context"
import { WishlistProvider } from "@/context/wishlist-context"
import { RecentlyViewedProvider } from "@/context/recently-viewed-context"
import { CurrencyProvider } from "@/components/currency-provider"

export default async function StorefrontLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const categories = await listCategories().catch(() => [])
  return (
    <CurrencyProvider>
    <CartProvider>
      <WishlistProvider>
        <RecentlyViewedProvider>
          <TooltipProvider>
            <div data-storefront className="flex min-h-screen flex-col bg-background">
              <ScrollProgress />
              <StoreHeader categories={categories} />
              <main id="main-content" className="flex-1">
                {children}
              </main>
              <StoreFooter />
              <BackToTop />
            </div>
          </TooltipProvider>
        </RecentlyViewedProvider>
      </WishlistProvider>
    </CartProvider>
    </CurrencyProvider>
  )
}
