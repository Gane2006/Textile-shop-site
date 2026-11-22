import { cartMutation, jsonError } from "@/app/api/cart/helper"
import { addToCart } from "@/lib/cart"
import { addToCartSchema } from "@/lib/validators"

export const dynamic = "force-dynamic"

export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  const parsed = addToCartSchema.safeParse(body)
  if (!parsed.success) {
    return jsonError("invalid_input", parsed.error.issues[0]?.message ?? "Invalid item.", 400)
  }
  return cartMutation(req, "add", () => addToCart(parsed.data))
}
