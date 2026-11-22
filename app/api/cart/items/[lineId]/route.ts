import { cartMutation, jsonError } from "@/app/api/cart/helper"
import { updateCartItemQuantity, removeCartLine } from "@/lib/cart"
import { updateCartItemSchema } from "@/lib/validators"

export const dynamic = "force-dynamic"

export async function PATCH(req: Request, { params }: { params: Promise<{ lineId: string }> }) {
  const { lineId } = await params
  const body = await req.json().catch(() => null)
  const parsed = updateCartItemSchema.safeParse(body)
  if (!parsed.success) return jsonError("invalid_input", "Invalid quantity.", 400)
  return cartMutation(req, "update", () => updateCartItemQuantity(lineId, parsed.data.quantity))
}

export async function DELETE(req: Request, { params }: { params: Promise<{ lineId: string }> }) {
  const { lineId } = await params
  return cartMutation(req, "remove", () => removeCartLine(lineId))
}
