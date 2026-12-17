import "server-only"
import { db } from "@/lib/db"
import { DEFAULT_SHOP_TIMEZONE } from "@/lib/analytics/timezone"

export interface AdminEditableSettings {
  shopName: string
  consoleName: string
  shopTimezone: string
  supportInbox: string
  lowStockThreshold: number
  slowMovingDays: number
  telegramBotEnabled: boolean
}

export const DEFAULT_ADMIN_SETTINGS: AdminEditableSettings = {
  shopName: "Sri Lakshmi Textiles",
  consoleName: "Operations Console",
  shopTimezone: DEFAULT_SHOP_TIMEZONE,
  supportInbox: process.env.SUPPORT_INBOX ?? "support@ember.example",
  lowStockThreshold: 10,
  slowMovingDays: 30,
  telegramBotEnabled: true,
}

export async function getAdminSettings(): Promise<AdminEditableSettings> {
  const rows = db.systemSetting
    ? await db.systemSetting
        .findMany({
          where: {
            key: {
              in: [
                "shop_name",
                "console_name",
                "shop_timezone",
                "support_inbox",
                "low_stock_threshold",
                "slow_moving_days",
                "telegram_bot_enabled",
              ],
            },
          },
        })
        .catch(() => [])
    : []

  const map = new Map(rows.map((r) => [r.key, r.value]))
  const lowRaw = Number.parseInt(map.get("low_stock_threshold") ?? "", 10)
  const slowRaw = Number.parseInt(map.get("slow_moving_days") ?? "", 10)

  return {
    shopName: map.get("shop_name")?.trim() || DEFAULT_ADMIN_SETTINGS.shopName,
    consoleName: map.get("console_name")?.trim() || DEFAULT_ADMIN_SETTINGS.consoleName,
    shopTimezone: map.get("shop_timezone")?.trim() || DEFAULT_ADMIN_SETTINGS.shopTimezone,
    supportInbox: map.get("support_inbox")?.trim() || DEFAULT_ADMIN_SETTINGS.supportInbox,
    lowStockThreshold: Number.isFinite(lowRaw) && lowRaw >= 1 && lowRaw <= 500 ? lowRaw : DEFAULT_ADMIN_SETTINGS.lowStockThreshold,
    slowMovingDays: Number.isFinite(slowRaw) && slowRaw >= 1 && slowRaw <= 365 ? slowRaw : DEFAULT_ADMIN_SETTINGS.slowMovingDays,
    telegramBotEnabled: map.get("telegram_bot_enabled") !== "false",
  }
}
