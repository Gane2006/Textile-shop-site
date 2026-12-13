import { randomUUID } from "node:crypto"

import type { AdminColorVariantInput } from "@/lib/validators"

/**
 * De-duplicate colours within one request. The Variant table treats
 * (productId, type, value) as unique, so the same swatch must not be inserted
 * twice when staff add colours in bulk.
 */
export function uniqueColorVariants(colors: AdminColorVariantInput[]): AdminColorVariantInput[] {
  const seen = new Set<string>()
  return colors.filter((color) => {
    const key = color.value.trim().toLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** Build colour-variant rows with unique, human-readable SKUs. */
export function colorVariantRows(productSku: string, colors: AdminColorVariantInput[]) {
  return colors.map((color) => ({
    name: color.name.trim(),
    type: "color",
    value: color.value.trim().toLowerCase(),
    stock: color.stock,
    sku: `${productSku}-CL-${randomUUID().slice(0, 8).toUpperCase()}`,
  }))
}
