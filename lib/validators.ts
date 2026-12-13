import { z } from "zod"

// Boundary validation for every route handler / mutation. Parse at the edge,
// trust inside.

export const selectedVariantSchema = z.object({
  type: z.enum(["size", "color"]),
  value: z.string().min(1).max(60),
})
export type SelectedVariant = z.infer<typeof selectedVariantSchema>

export const addToCartSchema = z.object({
  productId: z.string().min(1).max(64),
  quantity: z.number().int().min(1).max(20).default(1),
  selectedVariants: z.array(selectedVariantSchema).max(4).default([]),
})
export type AddToCartInput = z.infer<typeof addToCartSchema>

export const updateCartItemSchema = z.object({
  quantity: z.number().int().min(0).max(20),
})

export const applyDiscountSchema = z.object({
  code: z.string().min(1).max(40),
})

export const savedActionSchema = z.object({
  lineId: z.string().min(1).max(64),
})

export const restoreSavedSchema = z.object({
  savedId: z.string().min(1).max(64),
})

export const newsletterSchema = z.object({
  email: z.email().max(254),
})

export const notifyMeSchema = z.object({
  productId: z.string().min(1).max(64),
  email: z.email().max(254),
})

export const reviewSubmitSchema = z.object({
  productId: z.string().min(1).max(64),
  rating: z.number().int().min(1).max(5),
  title: z.string().min(2).max(120),
  body: z.string().min(8).max(4000),
})

export const questionSubmitSchema = z.object({
  productId: z.string().min(1).max(64),
  question: z.string().min(4).max(1000),
})

const addressSchema = z.object({
  label: z.string().min(1).max(40).default("Home"),
  name: z.string().min(2).max(120),
  street: z.string().min(4).max(200),
  city: z.string().min(2).max(120),
  state: z.string().min(1).max(80),
  zip: z.string().min(2).max(20),
  country: z.string().min(2).max(2).default("US"),
  phone: z.string().max(40).optional(),
})

export const checkoutSchema = z.object({
  email: z.email().max(254),
  shippingAddress: addressSchema,
  billingSameAsShipping: z.boolean().default(true),
  billingAddress: addressSchema.optional(),
  shippingMethod: z.enum(["standard", "express"]).default("standard"),
  currency: z.enum(["USD", "EUR", "GBP", "INR", "JPY"]).default("USD"),
  fitGuarantee: z.boolean().default(false),
  marketingOptIn: z.boolean().default(false),
  notes: z.string().max(500).optional(),
})
export type CheckoutInput = z.infer<typeof checkoutSchema>

export const registerSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.email().max(254),
  password: z.string().min(8).max(200)
    .regex(/[a-zA-Z]/, "Password must contain a letter")
    .regex(/[0-9]/, "Password must contain a number"),
  marketingOptIn: z.boolean().default(false),
})

export const loginSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(200),
})

export const forgotPasswordSchema = z.object({
  email: z.email().max(254),
})

export const resetPasswordSchema = z.object({
  token: z.string().min(10).max(200),
  password: z.string().min(8).max(200)
    .regex(/[a-zA-Z]/, "Password must contain a letter")
    .regex(/[0-9]/, "Password must contain a number"),
})

export const verifyEmailSchema = z.object({
  token: z.string().min(10).max(200),
})

export const addressInputSchema = addressSchema.extend({
  isDefault: z.boolean().default(false),
})

export const profileUpdateSchema = z.object({
  name: z.string().min(2).max(120),
  phone: z.string().max(40).optional().nullable(),
  marketingOptIn: z.boolean().optional(),
})

export const fitProfileSchema = z.object({
  // normalized vector only — raw measurements are derived client-side and never sent
  fitVector: z.tuple([
    z.number().min(0).max(1),
    z.number().min(0).max(1),
    z.number().min(0).max(1),
    z.number().min(0).max(1),
    z.number().min(0).max(1),
    z.number().min(0).max(1),
  ]),
  preferredFit: z.enum(["slim", "true-to-size", "relaxed"]).default("true-to-size"),
  unit: z.enum(["cm", "in"]).default("cm"),
  consent: z.literal(true, { error: "Explicit consent is required to store your Fit Passport" }),
})

export const returnRequestSchema = z.object({
  orderNumber: z.string().min(4).max(40),
  type: z.enum(["return", "exchange"]),
  reason: z.enum(["doesnt-fit", "wrong-item", "damaged", "changed-mind", "quality", "other"]),
  details: z.string().max(2000).default(""),
  items: z.array(z.object({
    orderItemId: z.string().min(1).max(64),
    quantity: z.number().int().min(1).max(10),
    exchangeToVariantId: z.string().max(64).optional(), // replacement size variant for exchanges
  })).min(1).max(20),
})
export type ReturnRequestInput = z.infer<typeof returnRequestSchema>

// ── Admin ─────────────────────────────────────────────────────
export const adminOrderStatusSchema = z.object({
  orderId: z.string().min(1).max(64),
  status: z.enum(["pending", "processing", "shipped", "delivered", "cancelled"]),
  trackingNumber: z.string().max(120).optional(),
})

export const adminProductStatusSchema = z.object({
  productId: z.string().min(1).max(64),
  status: z.enum(["active", "draft", "archived"]),
})

export const adminStockUpdateSchema = z.object({
  productId: z.string().min(1).max(64),
  variantId: z.string().max(64).optional(),
  stock: z.number().int().min(0).max(1_000_000),
})

export const adminColorVariantSchema = z.object({
  name: z.string().trim().min(1, "Give each colour a name.").max(60),
  value: z
    .string()
    .trim()
    .min(1, "Choose a swatch colour.")
    .max(60)
    .regex(/^#[0-9a-fA-F]{6}$/, "Swatch must be a 6-digit hex colour."),
  stock: z.number().int().min(0).max(1_000_000).default(0),
})
export type AdminColorVariantInput = z.infer<typeof adminColorVariantSchema>

export const adminProductCreateSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(120),
  sku: z
    .string()
    .trim()
    .min(2, "SKU must be at least 2 characters.")
    .max(64)
    .regex(/^[A-Za-z0-9._-]+$/, "SKU may only use letters, numbers, dot, dash and underscore."),
  categoryId: z.string().min(1, "Choose a category.").max(64),
  brand: z.string().trim().min(1).max(80).default("Lakshimi Textiles"),
  priceCents: z.number().int().min(0).max(100_000_000),
  salePriceCents: z.number().int().min(0).max(100_000_000).nullable().optional(),
  stock: z.number().int().min(0).max(1_000_000).default(0),
  status: z.enum(["active", "draft", "archived"]).default("draft"),
  description: z.string().trim().max(2_000).default(""),
  image: z
    .string()
    .trim()
    .min(1, "Add an image URL.")
    .max(500)
    .refine((value) => /^https?:\/\//i.test(value) || value.startsWith("/"), "Use an http(s) URL or a site-root path."),
  colorVariants: z.array(adminColorVariantSchema).max(20).default([]),
})

/** Editing sends the same complete payload as creating; the route owns uniqueness checks. */
export const adminProductUpdateSchema = adminProductCreateSchema

export const adminDiscountUpsertSchema = z.object({
  id: z.string().max(64).optional(),
  code: z.string().min(2).max(40).regex(/^[A-Za-z0-9_-]+$/, "Letters, numbers, dash and underscore only"),
  description: z.string().max(200).default(""),
  type: z.enum(["percentage", "fixed", "free_shipping"]),
  value: z.number().int().min(0),
  minOrderCents: z.number().int().min(0).default(0),
  usageLimit: z.number().int().min(0).default(0),
  usagePerCustomer: z.number().int().min(0).default(0),
  applicableCategories: z.array(z.string().max(60)).max(20).default([]),
  stackable: z.boolean().default(false),
  status: z.enum(["active", "disabled", "expired"]).default("active"),
  expiresAt: z.string().datetime().nullable().optional(),
})

export const adminReviewModerationSchema = z.object({
  reviewId: z.string().min(1).max(64),
  status: z.enum(["approved", "pending", "rejected"]),
})

export const adminRoleUpdateSchema = z.object({
  customerId: z.string().min(1).max(64),
  role: z.enum(["customer", "staff", "admin"]),
})
