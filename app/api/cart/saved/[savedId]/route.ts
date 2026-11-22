import { cartMutation } from "@/app/api/cart/helper"
import { restoreSavedLine, removeSavedLine } from "@/lib/cart"

export const dynamic = "force-dynamic"

export async function POST(req: Request, { params }: { params: Promise<{ savedId: string }> }) {
  const { savedId } = await params
  return cartMutation(req, "restore", () => restoreSavedLine(savedId))
}

export async function DELETE(req: Request, { params }: { params: Promise<{ savedId: string }> }) {
  const { savedId } = await params
  return cartMutation(req, "unsave", () => removeSavedLine(savedId))
}
