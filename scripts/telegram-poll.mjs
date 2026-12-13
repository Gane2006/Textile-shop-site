#!/usr/bin/env node
// Local development helper: long-poll Telegram and forward each update to the
// running Next.js app's /api/telegram/webhook route. This keeps every bit of
// bot logic inside the app (no duplicated handler code, no server-only imports
// in a standalone script).
//
// Usage (app must be running):
//   npm run telegram:poll
//
// In production use a webhook (see scripts/telegram-set-webhook.mjs) instead.

const token = process.env.TELEGRAM_BOT_TOKEN
const secret = process.env.TELEGRAM_WEBHOOK_SECRET ?? ""
const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/+$/, "")

if (!token) {
  console.error("TELEGRAM_BOT_TOKEN is not set. Add it to .env first.")
  process.exit(1)
}
if (process.env.TELEGRAM_BOT_ENABLED !== "1") {
  console.warn("TELEGRAM_BOT_ENABLED is not \"1\"; the webhook will acknowledge but ignore updates.")
}

const api = `https://api.telegram.org/bot${token}`
let offset = 0
let running = true

process.on("SIGINT", () => {
  running = false
  console.log("\nStopping polling…")
})

// A webhook and getUpdates are mutually exclusive; clear any existing webhook.
await fetch(`${api}/deleteWebhook`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ drop_pending_updates: false }),
}).catch(() => {})

console.log(`Polling Telegram and forwarding to ${appUrl}/api/telegram/webhook`)

while (running) {
  try {
    const res = await fetch(`${api}/getUpdates?timeout=30&offset=${offset}`, { signal: AbortSignal.timeout(40_000) })
    const body = await res.json()
    if (!body.ok) {
      console.error("getUpdates failed:", body.description ?? res.status)
      await new Promise((resolve) => setTimeout(resolve, 3000))
      continue
    }
    for (const update of body.result ?? []) {
      const forwarded = await fetch(`${appUrl}/api/telegram/webhook`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-telegram-bot-api-secret-token": secret,
        },
        body: JSON.stringify(update),
      }).catch((error) => ({ ok: false, status: 0, statusText: String(error) }))
      if (!forwarded.ok) {
        console.error(`Forward failed for update ${update.update_id}:`, forwarded.status, forwarded.statusText)
        if (forwarded.status === 401) {
          console.error("Webhook rejected the secret. Check TELEGRAM_WEBHOOK_SECRET in .env.")
          process.exit(1)
        }
        // Do not advance the offset: retry this update on the next poll.
        await new Promise((resolve) => setTimeout(resolve, 3000))
        break
      }
      offset = update.update_id + 1
    }
  } catch (error) {
    if (!running) break
    console.error("Polling error:", error instanceof Error ? error.message : error)
    await new Promise((resolve) => setTimeout(resolve, 3000))
  }
}
