import { cartMutation, jsonError } from "@/app/api/cart/helper"
import { saveLineForLater } from "@/lib/cart"
import { savedActionSchema } from "@/lib/validators"

export const dynamic = "force-dynamic"

export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  const parsed = savedActionSchema.safeParse(body)
  if (!parsed.success) return jsonError("invalid_input", "Invalid cart line.", 400)
  return cartMutation(req, "save", () => saveLineForLater(parsed.data.lineId))
}
