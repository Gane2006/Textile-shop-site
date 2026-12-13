"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { apiFetch, ApiError } from "@/lib/client-api"
import { inrCentsToUsdCents, roundHalfUp, usdCentsToInrCents } from "@/lib/money"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export type CategoryOption = { id: string; name: string; slug: string }

export type ProductFormProduct = {
  id: string
  name: string
  sku: string
  categoryId: string
  brand: string
  priceCents: number
  salePriceCents: number | null
  stock: number
  status: string
  image: string
  description: string
  variants: Array<{ id: string; name: string; type: string; value: string; stock: number }>
}

type FormState = {
  name: string
  sku: string
  categoryId: string
  brand: string
  price: string
  salePrice: string
  stock: string
  status: string
  image: string
  description: string
}

type ColorDraft = {
  name: string
  value: string
  stock: string
}

function emptyForm(categories: CategoryOption[]): FormState {
  return {
    name: "",
    sku: "",
    categoryId: categories[0]?.id ?? "",
    brand: "Lakshimi Textiles",
    price: "",
    salePrice: "",
    stock: "0",
    status: "draft",
    image: "",
    description: "",
  }
}

function formFromProduct(product: ProductFormProduct): FormState {
  return {
    name: product.name,
    sku: product.sku,
    categoryId: product.categoryId,
    brand: product.brand,
    price: (usdCentsToInrCents(product.priceCents) / 100).toFixed(2),
    salePrice: product.salePriceCents === null ? "" : (usdCentsToInrCents(product.salePriceCents) / 100).toFixed(2),
    stock: String(product.stock),
    status: product.status,
    image: product.image,
    description: product.description,
  }
}

function parseCents(value: string): number | null {
  const normalized = value.trim().replace(/[₹$,\s]/g, "")
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null
  const cents = roundHalfUp(Number(normalized) * 100)
  return Number.isSafeInteger(cents) ? cents : null
}

function emptyColor(): ColorDraft {
  return { name: "", value: "#000000", stock: "0" }
}

/**
 * Controlled form used by both Add product and the row-level Edit action.
 * Mount it only while open so the form reinitialises for each product.
 */
export function ProductFormDialog({
  categories,
  open,
  onOpenChange,
  product = null,
}: {
  categories: CategoryOption[]
  open: boolean
  onOpenChange: (open: boolean) => void
  product?: ProductFormProduct | null
}) {
  const router = useRouter()
  const [busy, setBusy] = React.useState(false)
  const [form, setForm] = React.useState<FormState>(() =>
    product ? formFromProduct(product) : emptyForm(categories),
  )
  const [colors, setColors] = React.useState<ColorDraft[]>([])
  const editing = product !== null
  const existingColors = React.useMemo(
    () => (product?.variants ?? []).filter((variant) => variant.type === "color"),
    [product],
  )

  function setField(key: keyof FormState, value: string) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  function addColor() {
    setColors((current) => [...current, emptyColor()])
  }

  function updateColor(index: number, key: keyof ColorDraft, value: string) {
    setColors((current) => current.map((color, i) => (i === index ? { ...color, [key]: value } : color)))
  }

  function removeColor(index: number) {
    setColors((current) => current.filter((_, i) => i !== index))
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const priceInrCents = parseCents(form.price)
    const salePriceInrCents = form.salePrice.trim() ? parseCents(form.salePrice) : null

    if (priceInrCents === null) {
      toast.error("Enter a valid price using at most two decimal places.")
      return
    }
    if (form.salePrice.trim() && salePriceInrCents === null) {
      toast.error("Enter a valid sale price using at most two decimal places.")
      return
    }
    if (salePriceInrCents !== null && salePriceInrCents >= priceInrCents) {
      toast.error("Sale price must be lower than the regular price.")
      return
    }
    if (!/^https?:\/\//i.test(form.image.trim()) && !form.image.trim().startsWith("/")) {
      toast.error("Image URL must start with http(s):// or /.")
      return
    }

    const namedColors = colors.filter((color) => color.name.trim().length > 0)
    if (namedColors.length !== colors.length) {
      toast.error("Give every new colour a name, or remove the empty row.")
      return
    }
    for (const color of namedColors) {
      if (!/^#[0-9a-f]{6}$/i.test(color.value.trim())) {
        toast.error(`Choose a swatch colour for ${color.name.trim()}.`)
        return
      }
      if (!/^\d+$/.test(color.stock.trim())) {
        toast.error(`Enter a whole-number stock for ${color.name.trim()}.`)
        return
      }
    }

    setBusy(true)
    try {
      const result = await apiFetch<{ product: { sku: string } }>(
        editing ? `/api/admin/products/${product!.id}` : "/api/admin/products",
        {
          method: editing ? "PATCH" : "POST",
          body: {
            name: form.name.trim(),
            sku: form.sku.trim().toUpperCase(),
            categoryId: form.categoryId,
            brand: form.brand.trim(),
            priceCents: inrCentsToUsdCents(priceInrCents),
            salePriceCents: salePriceInrCents === null ? null : inrCentsToUsdCents(salePriceInrCents),
            stock: Number.parseInt(form.stock, 10),
            status: form.status,
            description: form.description.trim(),
            image: form.image.trim(),
            colorVariants: namedColors.map((color) => ({
              name: color.name.trim(),
              value: color.value.trim(),
              stock: Number.parseInt(color.stock, 10),
            })),
          },
        },
      )
      toast.success(editing ? "Product updated" : "Product created", {
        description: `${result.product.sku} ${editing ? "was saved" : "was added to the catalogue"}${
          namedColors.length > 0 ? ` with ${namedColors.length} new colour${namedColors.length === 1 ? "" : "s"}` : ""
        }.`,
      })
      onOpenChange(false)
      router.refresh()
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : `Could not ${editing ? "update" : "create"} this product`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!busy) onOpenChange(next) }}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-heading text-base font-semibold">
            {editing ? `Edit ${product!.name}` : "Add a new product"}
          </DialogTitle>
          <DialogDescription>
            {editing
              ? "Update catalogue details. Prices are entered in Indian Rupees (INR); the product URL stays the same."
              : "Staff and admin accounts can create products. Prices are entered in Indian Rupees (INR)."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="new-product-name">Product name</Label>
            <Input
              id="new-product-name"
              required
              minLength={2}
              maxLength={120}
              value={form.name}
              onChange={(event) => setField("name", event.target.value)}
              placeholder="e.g. Relaxed Linen Shirt"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="new-product-sku">SKU</Label>
            <Input
              id="new-product-sku"
              required
              minLength={2}
              maxLength={64}
              pattern="[A-Za-z0-9._-]+"
              value={form.sku}
              onChange={(event) => setField("sku", event.target.value)}
              placeholder="EM-LINEN-NEW"
              className="font-mono uppercase"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="new-product-category">Category</Label>
            <select
              id="new-product-category"
              required
              value={form.categoryId}
              onChange={(event) => setField("categoryId", event.target.value)}
              className="h-9 w-full rounded-lg border border-border bg-background px-2 text-sm"
            >
              {categories.length === 0 && <option value="">No categories available</option>}
              {categories.map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="new-product-price">Price (INR)</Label>
            <Input
              id="new-product-price"
              required
              inputMode="decimal"
              pattern="^\d+(\.\d{1,2})?$"
              value={form.price}
              onChange={(event) => setField("price", event.target.value)}
              placeholder="4199.00"
              className="font-mono tabular-nums"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="new-product-sale">Sale price (INR, optional)</Label>
            <Input
              id="new-product-sale"
              inputMode="decimal"
              pattern="^\d+(\.\d{1,2})?$"
              value={form.salePrice}
              onChange={(event) => setField("salePrice", event.target.value)}
              placeholder="3499.00"
              className="font-mono tabular-nums"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="new-product-stock">Stock</Label>
            <Input
              id="new-product-stock"
              required
              inputMode="numeric"
              pattern="[0-9]*"
              min={0}
              max={1_000_000}
              value={form.stock}
              onChange={(event) => setField("stock", event.target.value)}
              className="font-mono tabular-nums"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="new-product-status">Status</Label>
            <select
              id="new-product-status"
              value={form.status}
              onChange={(event) => setField("status", event.target.value)}
              className="h-9 w-full rounded-lg border border-border bg-background px-2 text-sm capitalize"
            >
              {["draft", "active", "archived"].map((status) => (
                <option key={status} value={status}>{status}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="new-product-brand">Brand</Label>
            <Input
              id="new-product-brand"
              required
              maxLength={80}
              value={form.brand}
              onChange={(event) => setField("brand", event.target.value)}
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="new-product-image">Image URL</Label>
            <Input
              id="new-product-image"
              required
              maxLength={500}
              value={form.image}
              onChange={(event) => setField("image", event.target.value)}
              placeholder="https://…/product.jpg or /product.jpg"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="new-product-description">Short description (optional)</Label>
            <Input
              id="new-product-description"
              maxLength={2000}
              value={form.description}
              onChange={(event) => setField("description", event.target.value)}
              placeholder="One-line product summary"
            />
          </div>

          <div className="space-y-3 rounded-lg border border-border p-3 sm:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium">Colour variants</p>
                <p className="text-[11px] text-muted-foreground">
                  Add as many colours as you need in one save. Shoppers see the colour name; the swatch is used for the visual dot.
                </p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={addColor} disabled={busy}>
                <Plus className="size-3.5" aria-hidden="true" />
                Add colour
              </Button>
            </div>

            {existingColors.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-muted-foreground">Already on this product:</span>
                {existingColors.map((color) => (
                  <span
                    key={color.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[11px]"
                  >
                    <span className="size-2.5 rounded-full ring-1 ring-foreground/20" style={{ backgroundColor: color.value }} aria-hidden="true" />
                    {color.name}
                  </span>
                ))}
              </div>
            )}

            {colors.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No new colours queued. Existing colour stock can be edited in the products table after saving.
              </p>
            ) : (
              <div className="space-y-2">
                {colors.map((color, index) => (
                  <div key={index} className="grid gap-2 sm:grid-cols-[1fr_auto_7rem_auto] sm:items-end">
                    <div className="space-y-1">
                      <Label htmlFor={`new-colour-name-${index}`} className="text-[11px]">Colour name</Label>
                      <Input
                        id={`new-colour-name-${index}`}
                        value={color.name}
                        maxLength={60}
                        onChange={(event) => updateColor(index, "name", event.target.value)}
                        placeholder="e.g. Indigo"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`new-colour-value-${index}`} className="text-[11px]">Swatch</Label>
                      <input
                        id={`new-colour-value-${index}`}
                        type="color"
                        value={color.value}
                        onChange={(event) => updateColor(index, "value", event.target.value)}
                        className="h-9 w-14 cursor-pointer rounded-lg border border-border bg-background p-1"
                        aria-label={`Swatch colour for ${color.name || `colour ${index + 1}`}`}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`new-colour-stock-${index}`} className="text-[11px]">Stock</Label>
                      <Input
                        id={`new-colour-stock-${index}`}
                        inputMode="numeric"
                        pattern="[0-9]*"
                        value={color.stock}
                        onChange={(event) => updateColor(index, "stock", event.target.value)}
                        className="font-mono tabular-nums"
                      />
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${color.name || `colour ${index + 1}`}`}
                      onClick={() => removeColor(index)}
                      disabled={busy}
                    >
                      <Trash2 className="size-4 text-destructive" aria-hidden="true" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4 sm:col-span-2">
            <Button type="submit" disabled={busy || categories.length === 0}>
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {editing ? "Save changes" : "Create product"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
              Cancel
            </Button>
            <p className="text-xs text-muted-foreground">
              {editing
                ? "New colours are appended to the product; existing colour and size stock is managed in the table."
                : "New products can start with any number of colour variants; sizes and stock can be edited in the table afterwards."}
            </p>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
