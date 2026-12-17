"use client"

import * as React from "react"
import Link from "next/link"
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Power,
  RefreshCw,
  ShieldCheck,
  Webhook,
  XCircle,
} from "lucide-react"
import { toast } from "sonner"

import { apiFetch, ApiError } from "@/lib/client-api"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

export type TelegramConsolePayload = {
  status: "Connected" | "Disconnected" | "Configuration required" | "Webhook error"
  tokenConfigured: boolean
  envEnabled: boolean
  runtimeEnabled: boolean
  webhookSecretConfigured: boolean
  ownerChatIds: string[]
  bot: { id: number; username: string | null; firstName: string } | null
  webhook: {
    urlSet: boolean
    url: string | null
    pendingUpdateCount: number
    lastErrorDate: string | null
    lastErrorMessage: string | null
  } | null
  lastSuccessfulUpdateAt: string | null
  lastError: string | null
  totalTelegramProducts: number
  activityLogs: Array<{
    id: string
    createdAt: string
    actorId: string | null
    action: string
    entityType: string
    entityId: string | null
    meta: unknown
  }>
}

function StatusBadge({ status }: { status: TelegramConsolePayload["status"] }) {
  const styles: Record<TelegramConsolePayload["status"], { cls: string; icon: React.ReactNode }> = {
    Connected: {
      cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
      icon: <CheckCircle2 className="size-3.5" />,
    },
    Disconnected: {
      cls: "bg-muted text-muted-foreground border-border",
      icon: <Power className="size-3.5" />,
    },
    "Configuration required": {
      cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
      icon: <AlertCircle className="size-3.5" />,
    },
    "Webhook error": {
      cls: "bg-destructive/10 text-destructive border-destructive/30",
      icon: <XCircle className="size-3.5" />,
    },
  }
  const s = styles[status]
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${s.cls}`}>
      {s.icon}
      {status}
    </span>
  )
}

const ACTION_LABELS: Record<string, string> = {
  "telegram.product_created": "Product created",
  "telegram.product_updated": "Product updated",
  "telegram.stock_updated": "Stock updated",
  "telegram.product_unpublished": "Product unpublished",
  "telegram.unauthorized": "Unauthorized access rejected",
  "telegram.image_upload_failed": "Image upload failed",
  "telegram.integration_enabled": "Integration enabled",
  "telegram.integration_disabled": "Integration disabled",
}

export function TelegramConsoleClient({ initialData }: { initialData: TelegramConsolePayload }) {
  const [data, setData] = React.useState<TelegramConsolePayload>(initialData)
  const [busy, setBusy] = React.useState<string | null>(null)
  const [confirmToggle, setConfirmToggle] = React.useState<boolean | null>(null)

  async function runAction(action: "verify" | "check_webhook" | "toggle", enabled?: boolean) {
    setBusy(action)
    try {
      const res = await apiFetch<TelegramConsolePayload>("/api/admin/telegram", {
        method: "POST",
        body: JSON.stringify(action === "toggle" ? { action, enabled } : { action }),
      })
      setData(res)
      if (action === "toggle") {
        toast.success(enabled ? "Telegram integration enabled" : "Telegram integration paused safely")
      } else {
        toast.success(`Telegram status: ${res.status}`)
      }
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Telegram action failed")
    } finally {
      setBusy(null)
      setConfirmToggle(null)
    }
  }

  return (
    <div className="space-y-6">
      {/* Connection Overview Header */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Bot className="size-5" />
              </div>
              <div>
                <div className="flex items-center gap-2.5">
                  <CardTitle className="text-base">
                    {data.bot ? data.bot.firstName : "Telegram Bot"}
                    {data.bot?.username && (
                      <span className="ml-1.5 font-mono text-xs font-normal text-muted-foreground">
                        @{data.bot.username}
                      </span>
                    )}
                  </CardTitle>
                  <StatusBadge status={data.status} />
                </div>
                <p className="text-xs text-muted-foreground">
                  Token is stored server-side only and never exposed to the browser.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={Boolean(busy)}
                onClick={() => runAction("verify")}
              >
                {busy === "verify" ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <RefreshCw className="mr-1.5 size-3.5" />}
                Verify Connection
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={Boolean(busy)}
                onClick={() => runAction("check_webhook")}
              >
                {busy === "check_webhook" ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <Webhook className="mr-1.5 size-3.5" />}
                Check Webhook
              </Button>
              <Button
                variant={data.runtimeEnabled ? "destructive" : "default"}
                size="sm"
                disabled={Boolean(busy) || !data.tokenConfigured}
                onClick={() => setConfirmToggle(!data.runtimeEnabled)}
              >
                <Power className="mr-1.5 size-3.5" />
                {data.runtimeEnabled ? "Disable Bot" : "Enable Bot"}
              </Button>
              {data.bot?.username && (
                <Button
                  size="sm"
                  variant="secondary"
                  render={<a href={`https://t.me/${data.bot.username}`} target="_blank" rel="noopener noreferrer" />}
                >
                  Open Telegram Bot
                  <ExternalLink className="ml-1.5 size-3.5" />
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-border p-3">
              <p className="text-[11px] font-medium text-muted-foreground">Webhook Status</p>
              <p className="mt-1 text-sm font-semibold">
                {data.webhook?.urlSet ? "Active URL configured" : "Not set (polling or unset)"}
              </p>
              <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                {data.webhook?.url ?? "No webhook URL"}
              </p>
            </div>

            <div className="rounded-lg border border-border p-3">
              <p className="text-[11px] font-medium text-muted-foreground">Authorized Owner IDs</p>
              <p className="mt-1 font-mono text-sm font-semibold">
                {data.ownerChatIds.length > 0 ? data.ownerChatIds.join(", ") : "None configured"}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Secret: {data.webhookSecretConfigured ? "Configured" : "Unset"}
              </p>
            </div>

            <div className="rounded-lg border border-border p-3">
              <p className="text-[11px] font-medium text-muted-foreground">Last Successful Update</p>
              <p className="mt-1 font-mono text-xs font-semibold">
                {data.lastSuccessfulUpdateAt
                  ? new Date(data.lastSuccessfulUpdateAt).toLocaleString("en-IN")
                  : "No updates recorded yet"}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Pending updates: {data.webhook?.pendingUpdateCount ?? 0}
              </p>
            </div>

            <div className="rounded-lg border border-border p-3">
              <p className="text-[11px] font-medium text-muted-foreground">Telegram-Created Products</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums">{data.totalTelegramProducts}</p>
              <Link href="/admin/products?source=telegram" className="text-[11px] text-primary hover:underline">
                View Telegram products →
              </Link>
            </div>
          </div>

          {data.lastError && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <div>
                <strong>Last error:</strong> {data.lastError}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Tabs defaultValue="activity" className="space-y-4">
        <TabsList>
          <TabsTrigger value="activity">Activity Log ({data.activityLogs.length})</TabsTrigger>
          <TabsTrigger value="setup">Secure Setup Guide</TabsTrigger>
          <TabsTrigger value="instructions">Bot Commands & Help</TabsTrigger>
        </TabsList>

        <TabsContent value="activity">
          <Card>
            <CardContent className="pt-5">
              {data.activityLogs.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No Telegram activity logged yet.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date & Time</TableHead>
                      <TableHead>Telegram User</TableHead>
                      <TableHead>Action</TableHead>
                      <TableHead>Product / Entity</TableHead>
                      <TableHead>Result</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.activityLogs.map((log) => {
                      const meta = (log.meta ?? {}) as Record<string, unknown>
                      const result = String(meta.result ?? (meta.error ? "failed" : "success"))
                      return (
                        <TableRow key={log.id}>
                          <TableCell className="font-mono text-xs text-muted-foreground">
                            {new Date(log.createdAt).toLocaleString("en-IN")}
                          </TableCell>
                          <TableCell className="font-mono text-xs">{log.actorId ?? "—"}</TableCell>
                          <TableCell className="text-xs font-medium">
                            {ACTION_LABELS[log.action] ?? log.action}
                          </TableCell>
                          <TableCell className="text-xs">
                            {String(meta.name ?? meta.sku ?? log.entityId ?? "—")}
                            {meta.sku && meta.name ? ` (${String(meta.sku)})` : ""}
                          </TableCell>
                          <TableCell className="text-xs">
                            <span
                              className={
                                result === "failed" || result === "rejected"
                                  ? "font-medium text-destructive"
                                  : "font-medium text-emerald-600"
                              }
                            >
                              {result}
                            </span>
                            {typeof meta.error === "string" && (
                              <p className="text-[11px] text-destructive">{meta.error}</p>
                            )}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="setup">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="size-4 text-primary" />
                Secure Server Setup Checklist
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <ol className="list-decimal space-y-2.5 pl-5">
                <li>
                  <strong>Create a bot using BotFather:</strong> Open <code>@BotFather</code> on Telegram, run <code>/newbot</code>, and copy the bot token.
                </li>
                <li>
                  <strong>Configure the bot token securely on the server:</strong> Set <code>TELEGRAM_BOT_TOKEN</code> and <code>TELEGRAM_BOT_ENABLED=1</code> in your server environment (<code>.env</code>). Tokens are never stored in browser storage or returned by APIs.
                </li>
                <li>
                  <strong>Configure the authorized Telegram user ID:</strong> Add your numeric Telegram user/chat ID(s) to <code>TELEGRAM_OWNER_CHAT_IDS</code>.
                </li>
                <li>
                  <strong>Configure webhook URL and secret:</strong> Set <code>TELEGRAM_WEBHOOK_SECRET</code> and run <code>npm run telegram:set-webhook</code> (or <code>npm run telegram:poll</code> in local dev).
                </li>
                <li>
                  <strong>Verify the connection:</strong> Click <em>Verify Connection</em> above to test <code>getMe</code> and <code>getWebhookInfo</code> from the backend.
                </li>
              </ol>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="instructions">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Shop Owner Bot Guide</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground">
              <p>
                <strong className="text-foreground">Open the bot:</strong> Use the <em>Open Telegram Bot</em> button above (or search for <code>@{data.bot?.username ?? "your_bot"}</code> in Telegram) and tap <strong>Start</strong>.
              </p>
              <p>
                <strong className="text-foreground">Add products:</strong> Send <code>/add</code> or tap <em>Add Product</em>. Follow the guided prompts for photos, name, category, price (INR), and colour × size stock matrix.
              </p>
              <p>
                <strong className="text-foreground">Update stock:</strong> Send <code>/stock</code> or tap <em>Update Stock</em>, select the product, and enter the new quantities.
              </p>
              <p>
                <strong className="text-foreground">Find products:</strong> Send <code>/find &lt;name or SKU&gt;</code> to inspect, edit, or unpublish an item.
              </p>
              <p>
                <strong className="text-foreground">Cancel an operation:</strong> Send <code>/cancel</code> at any step to safely discard the current draft.
              </p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Confirmation Dialog for Enable/Disable */}
      <Dialog open={confirmToggle !== null} onOpenChange={(open) => !open && setConfirmToggle(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {confirmToggle ? "Enable Telegram Bot Integration?" : "Disable Telegram Bot Integration?"}
            </DialogTitle>
            <DialogDescription>
              {confirmToggle
                ? "Incoming Telegram webhook updates from authorized owner accounts will resume processing."
                : "This safely pauses webhook processing without deleting your bot token, webhook URL, or authorized user configuration."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmToggle(null)}>
              Cancel
            </Button>
            <Button
              variant={confirmToggle ? "default" : "destructive"}
              disabled={Boolean(busy)}
              onClick={() => confirmToggle !== null && runAction("toggle", confirmToggle)}
            >
              {busy === "toggle" && <Loader2 className="mr-1.5 size-4 animate-spin" />}
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
