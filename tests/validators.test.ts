import { describe, it, expect } from "vitest"
import {
  fitProfileSchema,
  returnRequestSchema,
  reviewSubmitSchema,
  adminOrderStatusSchema,
  adminProductUpdateSchema,
} from "@/lib/validators"

describe("fitProfileSchema", () => {
  const valid = { fitVector: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5], preferredFit: "true-to-size" as const, unit: "cm" as const, consent: true as const }

  it("requires explicit consent (GDPR Art. 7)", () => {
    expect(fitProfileSchema.safeParse({ ...valid, consent: false }).success).toBe(false)
  })

  it("rejects out-of-range vector values", () => {
    expect(fitProfileSchema.safeParse({ ...valid, fitVector: [2, 0.5, 0.5, 0.5, 0.5, 0.5] }).success).toBe(false)
  })

  it("accepts a valid payload", () => {
    expect(fitProfileSchema.safeParse(valid).success).toBe(true)
  })
})

describe("returnRequestSchema", () => {
  it("requires at least one line and a bounded quantity", () => {
    expect(returnRequestSchema.safeParse({ orderNumber: "EM-2026-000001", type: "return", reason: "changed-mind", items: [] }).success).toBe(false)
    expect(returnRequestSchema.safeParse({
      orderNumber: "EM-2026-000001", type: "exchange", reason: "doesnt-fit",
      items: [{ orderItemId: "x", quantity: 99 }],
    }).success).toBe(false)
  })
})

describe("reviewSubmitSchema", () => {
  it("enforces minimum body length", () => {
    expect(reviewSubmitSchema.safeParse({ productId: "p", rating: 5, title: "Ok", body: "short" }).success).toBe(false)
    expect(reviewSubmitSchema.safeParse({ productId: "p", rating: 5, title: "Good", body: "Long enough body of text." }).success).toBe(true)
  })
})

describe("adminOrderStatusSchema", () => {
  it("rejects arbitrary status strings", () => {
    expect(adminOrderStatusSchema.safeParse({ orderId: "o", status: "vip" }).success).toBe(false)
    expect(adminOrderStatusSchema.safeParse({ orderId: "o", status: "shipped" }).success).toBe(true)
  })
})

describe("adminProductUpdateSchema", () => {
  const valid = {
    name: "Relaxed Linen Shirt",
    sku: "EM-LINEN-M",
    categoryId: "cat-1",
    brand: "Lakshimi Textiles",
    priceCents: 4900,
    stock: 12,
    status: "active" as const,
    image: "/products/linen.jpg",
  }

  it("accepts the complete edit payload", () => {
    expect(adminProductUpdateSchema.safeParse(valid).success).toBe(true)
  })

  it("rejects invalid SKUs, statuses and image URLs", () => {
    expect(adminProductUpdateSchema.safeParse({ ...valid, sku: "bad sku!" }).success).toBe(false)
    expect(adminProductUpdateSchema.safeParse({ ...valid, status: "featured" }).success).toBe(false)
    expect(adminProductUpdateSchema.safeParse({ ...valid, image: "javascript:alert(1)" }).success).toBe(false)
  })
})
