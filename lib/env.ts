import "server-only"

// Central, validated environment access. Secrets are NEVER read ad-hoc via
// process.env across the codebase — go through this module so misconfiguration
// fails fast at boot, not mid-checkout.

const int = (v: string | undefined, fallback: number) => {
  const n = Number(v)
  return Number.isFinite(n) && v !== undefined && v !== "" ? Math.trunc(n) : fallback
}

export const env = {
  NODE_ENV: process.env.NODE_ENV ?? "development",
  isProd: process.env.NODE_ENV === "production",
  isTest: process.env.NODE_ENV === "test",

  DATABASE_URL: process.env.DATABASE_URL ?? "file:./dev.db",
  AUTH_SECRET: process.env.AUTH_SECRET ?? "",

  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY ?? "",
  STRIPE_PUBLISHABLE_KEY: process.env.STRIPE_PUBLISHABLE_KEY ?? "",
  STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET ?? "",
  STRIPE_TAX_ENABLED: process.env.STRIPE_TAX_ENABLED === "true",
  stripeEnabled: Boolean(process.env.STRIPE_SECRET_KEY),

  /**
   * DEV/DEMO ONLY. When set to "1" the checkout API finalizes orders without
   * Stripe so the full purchase path can be exercised locally/E2E. It is
   * always honored outside production, and in production only when
   * NEXT_PUBLIC_APP_URL is a loopback address (see devPaymentsEnabled). The
   * finalize logic is the same code path the Stripe webhook calls.
   */
  EMBER_DEV_PAYMENTS: process.env.EMBER_DEV_PAYMENTS === "1",

  RESEND_API_KEY: process.env.RESEND_API_KEY ?? "",
  EMAIL_FROM: process.env.EMAIL_FROM ?? "Lakshimi Textiles <orders@ember.example.com>",
  emailEnabled: Boolean(process.env.RESEND_API_KEY),

  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",

  FX_RATES_URL: process.env.FX_RATES_URL ?? "https://api.frankfurter.dev/v1/latest?base=USD",
  FX_CACHE_TTL_SECONDS: int(process.env.FX_CACHE_TTL_SECONDS, 86_400),

  SHIPPO_API_KEY: process.env.SHIPPO_API_KEY ?? "",
  shippoEnabled: Boolean(process.env.SHIPPO_API_KEY),

  // Telegram product-management bot. The bot only runs when a token is
  // configured AND the emergency kill switch is explicitly enabled.
  TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN ?? "",
  TELEGRAM_OWNER_CHAT_IDS: process.env.TELEGRAM_OWNER_CHAT_IDS ?? "",
  TELEGRAM_WEBHOOK_SECRET: process.env.TELEGRAM_WEBHOOK_SECRET ?? "",
  TELEGRAM_BOT_ENABLED: process.env.TELEGRAM_BOT_ENABLED === "1",
  telegramEnabled: Boolean(process.env.TELEGRAM_BOT_TOKEN) && process.env.TELEGRAM_BOT_ENABLED === "1",

  CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME ?? "",
  CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY ?? "",
  CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET ?? "",
  CLOUDINARY_FOLDER: process.env.CLOUDINARY_FOLDER ?? "lakshimi/products",
  cloudinaryEnabled: Boolean(
    process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET,
  ),

  SENTRY_DSN: process.env.SENTRY_DSN ?? "",

  SEED_DEMO_USERS: process.env.SEED_DEMO_USERS !== "false",

  /** Destination-rate fallback when a jurisdiction is unknown (documented in README). */
  STORE_DEFAULT_TAX_RATE: Number(process.env.STORE_DEFAULT_TAX_RATE ?? "0.08"),

  /** Standard shipping threshold (minor units of store currency) and price. */
  FREE_SHIPPING_THRESHOLD_CENTS: int(process.env.FREE_SHIPPING_THRESHOLD_CENTS, 10_000),
  STANDARD_SHIPPING_CENTS: int(process.env.STANDARD_SHIPPING_CENTS, 599),
  EXPRESS_SHIPPING_CENTS: int(process.env.EXPRESS_SHIPPING_CENTS, 1_299),
}

export function requireAuthSecret(): string {
  if (!env.AUTH_SECRET || env.AUTH_SECRET.length < 16) {
    throw new Error(
      "AUTH_SECRET is missing or too short. Set a 32+ byte random string in the environment (see .env.example).",
    )
  }
  return env.AUTH_SECRET
}
