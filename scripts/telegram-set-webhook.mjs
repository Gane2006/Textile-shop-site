#!/usr/bin/env node
// Registers the Telegram webhook. Run after deploying the app and setting
// TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET and NEXT_PUBLIC_APP_URL.
//
//   node --env-file=.env scripts/telegram-set-webhook.mjs
//
// Optional: TELEGRAM_PUBLIC_URL overrides NEXT_PUBLIC_APP_URL for the webhook.

const token = process.env.TELEGRAM_BOT_TOKEN
const secret = process.env.TELEGRAM_WEBHOOK_SECRET
const publicUrl = (process.env.TELEGRAM_PUBLIC_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/+$/, "")

if (!token || !secret || !publicUrl) {
  console.error("Set TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET and NEXT_PUBLIC_APP_URL (or TELEGRAM_PUBLIC_URL).")
  process.exit(1)
}

const webhookUrl = `${publicUrl}/api/telegram/webhook`
const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    url: webhookUrl,
    secret_token: secret,
    allowed_updates: ["message", "callback_query"],
    drop_pending_updates: false,
  }),
})
const body = await res.json()
if (!body.ok) {
  console.error("setWebhook failed:", body.description)
  process.exit(1)
}
console.log(`Webhook registered: ${webhookUrl}`)
