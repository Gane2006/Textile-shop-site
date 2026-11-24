"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"

import { apiFetch, ApiError } from "@/lib/client-api"
import { roundHalfUp } from "@/lib/money"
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
    price: (product.priceCents / 100).toFixed(2),
    salePrice: product.salePriceCents === null ? "" : (product.salePriceCents / 100).toFixed(2),
    stock: String(product.stock),
    status: product.status,
    image: product.image,
    description: product.description,
  }
}

function parseCents(value: string): number | null {
  const normalized = value.trim().replace(/[$,\s]/g, "")
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null
  const cents = roundHalfUp(Number(normalized) * 100)
  return Number.isSafeInteger(cents) ? cents : null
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
  const editing = product !== null

  function setField(key: keyof FormState, value: string) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const priceCents = parseCents(form.price)
    const salePriceCents = form.salePrice.trim() ? parseCents(form.salePrice) : null

    if (priceCents === null) {
      toast.error("Enter a valid price using at most two decimal places.")
      return
    }
    if (form.salePrice.trim() && salePriceCents === null) {
      toast.error("Enter a valid sale price using at most two decimal places.")
      return
    }
    if (salePriceCents !== null && salePriceCents >= priceCents) {
      toast.error("Sale price must be lower than the regular price.")
      return
    }
    if (!/^https?:\/\//i.test(form.image.trim()) && !form.image.trim().startsWith("/")) {
      toast.error("Image URL must start with http(s):// or /.")
      return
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
            priceCents,
            salePriceCents,
            stock: Number.parseInt(form.stock, 10),
            status: form.status,
            description: form.description.trim(),
            image: form.image.trim(),
          },
        },
      )
      toast.success(editing ? "Product updated" : "Product created", {
        description: `${result.product.sku} ${editing ? "was saved" : "was added to the catalogue"}.`,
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
              ? "Update catalogue details. Prices are entered in dollars and stored as integer cents; the product URL stays the same."
              : "Staff and admin accounts can create products. Prices are entered in dollars and stored as integer cents."}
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
            <Label htmlFor="new-product-price">Price (USD)</Label>
            <Input
              id="new-product-price"
              required
              inputMode="decimal"
              pattern="^\d+(\.\d{1,2})?$"
              value={form.price}
              onChange={(event) => setField("price", event.target.value)}
              placeholder="49.00"
              className="font-mono tabular-nums"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="new-product-sale">Sale price (optional)</Label>
            <Input
              id="new-product-sale"
              inputMode="decimal"
              pattern="^\d+(\.\d{1,2})?$"
              value={form.salePrice}
              onChange={(event) => setField("salePrice", event.target.value)}
              placeholder="39.00"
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
                ? "Variant stock is managed in the table; this form edits the catalogue details."
                : "New products start with no variants; stock can be edited in the table afterwards."}
            </p>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
