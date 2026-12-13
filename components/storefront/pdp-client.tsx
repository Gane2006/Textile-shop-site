"use client"

import { useState } from "react"
import type { Product } from "@/types"
import { Separator } from "@/components/ui/separator"
import { VariantSelector } from "@/components/storefront/variant-selector"
import { SizeGuideDialog } from "@/components/storefront/size-guide-dialog"
import { PdpStickyWrapper } from "@/components/storefront/pdp-sticky-wrapper"
import { NotifyMeForm } from "@/components/storefront/notify-me-form"
import { FitScorePanel } from "@/components/storefront/fit-score-panel"

import { Truck, RotateCcw, Shield } from "lucide-react"
import { DeliveryEstimate } from "@/components/storefront/delivery-estimate"
import { PriceFromUsd } from "@/components/price"
import { formatInr } from "@/lib/money"

interface PdpClientProps {
  product: Product
}

const SIZE_SELECTOR_ID = "pdp-size-selector"

export function PdpClient({ product }: PdpClientProps) {
  const colorVariants = product.variants.filter((v) => v.type === "color")
  const sizeVariants = product.variants.filter((v) => v.type === "size")

  // The selectors visually highlight their first option, so seed the parent
  // state with the same default. Otherwise Add to Cart thinks nothing is
  // selected and never sends the default variant to the server.
  const [selectedColor, setSelectedColor] = useState<string | null>(() => colorVariants[0]?.id ?? null)
  const [selectedSize, setSelectedSize] = useState<string | null>(() => sizeVariants[0]?.id ?? null)

  const selectedColorVariant = colorVariants.find((v) => v.id === selectedColor)
  const selectedSizeVariant = sizeVariants.find((v) => v.id === selectedSize)

  // Calculate adjusted price based on selected variant
  const basePrice = product.salePrice ?? product.price
  const priceAdjustment = (selectedColorVariant?.priceAdjustment ?? 0) + (selectedSizeVariant?.priceAdjustment ?? 0)
  const displayPrice = basePrice + priceAdjustment

  const savings = product.salePrice ? product.price - product.salePrice : 0
  const savingsPct = product.salePrice ? Math.round((savings / product.price) * 100) : 0

  // Get the label for the selected size (e.g. "M", "L")
  const selectedSizeLabel = selectedSizeVariant?.value ?? null
  const selectedVariants = [
    ...(selectedColorVariant ? [{ type: "color" as const, value: selectedColorVariant.name }] : []),
    ...(selectedSizeVariant ? [{ type: "size" as const, value: selectedSizeVariant.value }] : []),
  ]
  const scrollToSizeSelector = () => {
    document.getElementById(SIZE_SELECTOR_ID)?.scrollIntoView({ behavior: "smooth", block: "center" })
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Price */}
      <div className="flex items-baseline gap-2">
        {product.salePrice ? (
          <>
            <PriceFromUsd usd={displayPrice} className="text-2xl font-bold text-foreground" />
            <PriceFromUsd usd={product.price} className="text-base text-muted-foreground line-through" />
            <span className="text-sm font-semibold text-chart-4">{savingsPct}% OFF</span>
          </>
        ) : (
          <PriceFromUsd usd={displayPrice} className="text-2xl font-bold text-foreground" />
        )}
      </div>

      <p className="text-sm leading-relaxed text-muted-foreground">{product.description}</p>

      <Separator />

      {/* Color with name label */}
      {colorVariants.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium text-foreground">
            Color{selectedColorVariant ? `: ${selectedColorVariant.name}` : ""}
          </span>
          <div className="flex gap-2">
            {colorVariants.map((v) => (
              <button
                key={v.id}
                className={`size-8 rounded-full border-2 transition-colors ${selectedColor === v.id ? "border-primary ring-2 ring-primary/20" : "border-border"}`}
                style={{ backgroundColor: v.value }}
                onClick={() => setSelectedColor(v.id)}
                aria-label={v.name}
              />
            ))}
          </div>
        </div>
      )}

      {/* Size */}
      {sizeVariants.length > 0 && (
        <div className="flex flex-col gap-2" id={SIZE_SELECTOR_ID}>
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-foreground">Size</span>
            <SizeGuideDialog />
          </div>
          <VariantSelector variants={sizeVariants} type="size" onSelectionChange={(id) => setSelectedSize(id)} />
        </div>
      )}

      {/* Fit Passport score */}
      <FitScorePanel productId={product.id} />

      {/* Low stock */}
      {product.stock > 0 && product.stock <= 15 && (
        <p className="text-sm font-medium text-chart-4">
          Only {product.stock} left in stock
        </p>
      )}

      {/* Add to Cart / Notify Me */}
      {product.stock > 0 ? (
        <PdpStickyWrapper
          product={product}
          selectedSizeLabel={selectedSizeLabel}
          sizeSelectorId={SIZE_SELECTOR_ID}
          selectedVariants={selectedVariants}
          onRequireSelection={scrollToSizeSelector}
        />
      ) : (
        <NotifyMeForm productId={product.id} productName={product.name} />
      )}

      {/* Delivery & returns */}
      <div className="flex flex-col gap-3 rounded-lg border border-border p-4 text-sm">
        <DeliveryEstimate />
        <div className="flex flex-col gap-1.5 text-muted-foreground">
          <div className="flex items-center gap-2">
            <Truck className="size-4 shrink-0" />
            <span>Free standard shipping over {formatInr(10_000)}</span>
          </div>
          <div className="flex items-center gap-2">
            <RotateCcw className="size-4 shrink-0" />
            <span>30-day easy returns & exchanges</span>
          </div>
          <div className="flex items-center gap-2">
            <Shield className="size-4 shrink-0" />
            <span>Secure payment & Fit Guarantee on eligible apparel</span>
          </div>
        </div>
      </div>

    </div>
  )
}
