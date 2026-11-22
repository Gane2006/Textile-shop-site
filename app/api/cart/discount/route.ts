import { cartMutation, jsonError } from "@/app/api/cart/helper"
import { applyDiscountCode, removeDiscountCode } from "@/lib/cart"
import { applyDiscountSchema } from "@/lib/validators"

export const dynamic = "force-dynamic"

export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  const parsed = applyDiscountSchema.safeParse(body)
  if (!parsed.success) return jsonError("invalid_input", "Enter a valid code.", 400)
  return cartMutation(req, "discount", () => applyDiscountCode(parsed.data.code))
}

export async function DELETE(req: Request) {
  const body = await req.json().catch(() => null)
  const parsed = applyDiscountSchema.safeParse(body)
  if (!parsed.success) return jsonError("invalid_input", "Enter a valid code.", 400)
  return cartMutation(req, "discount", () => removeDiscountCode(parsed.data.code))
}
