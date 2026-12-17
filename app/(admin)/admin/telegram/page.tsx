import { AdminPage } from "@/components/admin/admin-page"
import { TelegramConsoleClient, type TelegramConsolePayload } from "@/components/admin/telegram-console-client"
import { db } from "@/lib/db"
import { env } from "@/lib/env"
import * as tg from "@/lib/telegram/client"
import { getOwnerChatIds, isTelegramRuntimeEnabled } from "@/lib/telegram/security"

export const dynamic = "force-dynamic"

export default async function AdminTelegramPage() {
  const tokenConfigured = Boolean(env.TELEGRAM_BOT_TOKEN)
  const runtimeEnabled = await isTelegramRuntimeEnabled()
  const ownerChatIds = getOwnerChatIds()

  let botInfo: { id: number; username?: string; first_name: string } | null = null
  let webhookInfo: tg.TelegramWebhookInfo | null = null
  let liveError: string | null = null

  if (tokenConfigured) {
    try {
      const [me, wh] = await Promise.all([tg.getMe(), tg.getWebhookInfo()])
      botInfo = me
      webhookInfo = wh
    } catch (err) {
      liveError = err instanceof Error ? err.message : String(err)
    }
  }

  const [lastSuccessSetting, lastErrorSetting, totalTelegramProducts, activityLogs] = await Promise.all([
    db.systemSetting.findUnique({ where: { key: "telegram_last_success_at" } }).catch(() => null),
    db.systemSetting.findUnique({ where: { key: "telegram_last_error" } }).catch(() => null),
    db.product.count({ where: { createdVia: "telegram" } }),
    db.activityLog.findMany({
      where: { actorType: "telegram" },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ])

  let status: TelegramConsolePayload["status"] = "Disconnected"
  if (!tokenConfigured || ownerChatIds.length === 0) {
    status = "Configuration required"
  } else if (!runtimeEnabled) {
    status = "Disconnected"
  } else if (liveError || webhookInfo?.last_error_message) {
    status = "Webhook error"
  } else if (botInfo) {
    status = "Connected"
  }

  const initialData: TelegramConsolePayload = {
    status,
    tokenConfigured,
    envEnabled: env.TELEGRAM_BOT_ENABLED,
    runtimeEnabled,
    webhookSecretConfigured: Boolean(env.TELEGRAM_WEBHOOK_SECRET),
    ownerChatIds: ownerChatIds.map((id) => String(id)),
    bot: botInfo
      ? { id: botInfo.id, username: botInfo.username ?? null, firstName: botInfo.first_name }
      : null,
    webhook: webhookInfo
      ? {
          urlSet: Boolean(webhookInfo.url),
          url: webhookInfo.url || null,
          pendingUpdateCount: webhookInfo.pending_update_count,
          lastErrorDate: webhookInfo.last_error_date ? new Date(webhookInfo.last_error_date * 1000).toISOString() : null,
          lastErrorMessage: webhookInfo.last_error_message ?? null,
        }
      : null,
    lastSuccessfulUpdateAt: lastSuccessSetting?.value ?? null,
    lastError: liveError ?? webhookInfo?.last_error_message ?? lastErrorSetting?.value ?? null,
    totalTelegramProducts,
    activityLogs: activityLogs.map((l) => ({
      id: l.id,
      createdAt: l.createdAt.toISOString(),
      actorId: l.actorId,
      action: l.action,
      entityType: l.entityType,
      entityId: l.entityId,
      meta: l.meta,
    })),
  }

  return (
    <AdminPage
      eyebrow="Integrations"
      title="Telegram Integration"
      description="Monitor bot health, verify webhook delivery, inspect Telegram product activity, and manage integration state."
    >
      <TelegramConsoleClient initialData={initialData} />
    </AdminPage>
  )
}
