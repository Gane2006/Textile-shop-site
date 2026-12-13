#!/usr/bin/env node
// Removes the Telegram webhook (use before local long-polling or when rotating
// the bot). Run: node --env-file=.env scripts/telegram-delete-webhook.mjs

const token = process.env.TELEGRAM_BOT_TOKEN
if (!token) {
  console.error("TELEGRAM_BOT_TOKEN is not set.")
  process.exit(1)
}
const res = await fetch(`https://api.telegram.org/bot${token}/deleteWebhook`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ drop_pending_updates: false }),
})
const body = await res.json()
console.log(body.ok ? "Webhook removed." : `deleteWebhook failed: ${body.description}`)
process.exit(body.ok ? 0 : 1)
