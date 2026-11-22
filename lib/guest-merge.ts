import "server-only"
import { db } from "@/lib/db"
import { getGuestKey } from "@/lib/session"
import { mergeGuestCartOnLogin } from "@/lib/cart"
import { mergeWishlistOnLogin } from "@/lib/wishlist"

// Single entry point called on successful sign-in: folds every guest
// artifact (cart, saved-for-later, wishlist) into the customer's account.

export async function mergeGuestDataOnLogin(customerId: string) {
  await mergeGuestCartOnLogin(customerId)

  const guestKey = await getGuestKey()
  if (guestKey) {
    const guestSaved = await db.savedForLaterItem.findMany({ where: { sessionId: guestKey } })
    for (const row of guestSaved) {
      const exists = await db.savedForLaterItem.findFirst({ where: { customerId, productId: row.productId } })
      if (!exists) {
        await db.savedForLaterItem.create({
          data: {
            customerId,
            productId: row.productId,
            quantity: row.quantity,
            selectedVariants: row.selectedVariants as object,
            sessionId: null,
          },
        })
      }
    }
    await db.savedForLaterItem.deleteMany({ where: { sessionId: guestKey } })
    await mergeWishlistOnLogin(customerId)
  }
}
