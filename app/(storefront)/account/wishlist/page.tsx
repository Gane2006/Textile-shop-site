import { WishlistClient } from "./wishlist-client"
export const dynamic = "force-dynamic"
export default function WishlistPage() {
  return (
    <div>
      <h2 className="text-lg font-semibold text-foreground">Wishlist</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">Products you&apos;re keeping an eye on. Price drops are flagged automatically.</p>
      <WishlistClient />
    </div>
  )
}
