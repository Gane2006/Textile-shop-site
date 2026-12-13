# Telegram product bot

Free, owner-only product management over Telegram. It shares the existing
product catalogue, admin dashboard and storefront — there is no second backend
or separate product database.

## What the owner can do

| Command | Action |
| --- | --- |
| `/start` | Main menu |
| `/addproduct` | Photos → name → category → subcategory → description → INR prices → colours → sizes → stock per colour/size → preview → Draft / Publish |
| `/updateproduct` | Search, then edit name, description, price, category, status or photos |
| `/stock` | Set stock for a colour/size combination |
| `/findproduct` | Search by name or SKU |
| `/unpublish` | Archive a product (hidden from the storefront, kept in admin) |
| `/cancel` | Abandon the current flow and clean up unused uploads |

Published products become `active` and appear on the storefront. Drafts and
unpublished products stay visible in the admin dashboard. Stock is the same
stock used by the cart and checkout.

## Environment

Copy the values into `.env` (never commit it):

```dotenv
TELEGRAM_BOT_TOKEN="123456:ABC..."
TELEGRAM_OWNER_CHAT_IDS="123456789"   # comma-separated numeric chat ids
TELEGRAM_WEBHOOK_SECRET="long-random-string"
TELEGRAM_BOT_ENABLED="1"              # kill switch; anything else disables the bot

# Optional in local dev, required in production (otherwise uploads are rejected)
CLOUDINARY_CLOUD_NAME=""
CLOUDINARY_API_KEY=""
CLOUDINARY_API_SECRET=""
CLOUDINARY_FOLDER="lakshimi/products"
```

### Finding the owner chat id

1. Leave `TELEGRAM_OWNER_CHAT_IDS` empty.
2. Start the app and the local poller (or the production webhook).
3. Send `/start` to the bot.
4. It replies with `Your Telegram chat id is: …`. Add that number to
   `TELEGRAM_OWNER_CHAT_IDS`, restart the app and send `/start` again.

Only chat ids in the allowlist can use the bot. Unknown users receive an
"not authorised" reply and are logged.

## Local development (long polling)

Telegram cannot reach `localhost`, so the poller pulls updates and forwards them
to the app's webhook route. Both commands must run while the app is running:

```bash
npm run dev          # or: npm run build && npm run start
npm run telegram:poll
```

`telegram:poll` removes any registered webhook first (Telegram allows either
polling or a webhook, not both).

## Production (webhook)

Deploy the app on HTTPS, set `NEXT_PUBLIC_APP_URL` to the public origin, then:

```bash
npm run telegram:set-webhook
```

The webhook is `POST /api/telegram/webhook`. Every request must carry
`X-Telegram-Bot-Api-Secret-Token` matching `TELEGRAM_WEBHOOK_SECRET`; requests
without it get `401`. To stop the bot immediately, set
`TELEGRAM_BOT_ENABLED="0"` and restart (or redeploy). To remove the webhook:

```bash
npm run telegram:delete-webhook
```

## Security notes

- Owner allowlist checked on every update, for both messages and button presses.
- Webhook secret verified with a constant-time comparison.
- Secrets are server-only (`lib/env.ts`), never returned to clients or logged.
- Updates are deduplicated by `update_id` (`TelegramUpdate` table), so Telegram
  retries cannot create duplicate products.
- Conversations expire after 30 minutes and are swept opportunistically.
- Rate limit: 45 updates per minute per Telegram user.
- The bot never asks for passwords, OTPs or card details.
- No permanent delete is exposed through Telegram; `/unpublish` archives only.

## Image handling

Telegram photos are downloaded with `getFile`, validated (JPEG/PNG/WebP, max
10 MB) and uploaded to Cloudinary. Only the permanent Cloudinary URL and
`public_id` are stored. In local development, if Cloudinary is not configured,
images are saved under `public/uploads/telegram` (gitignored) so the flow can be
tested. A production deployment without Cloudinary refuses uploads.

Unused images are deleted when a conversation is cancelled, when photos are
replaced, and when a database write fails unexpectedly.

## Data model

Additive migration `prisma/migrations/20261208120000_telegram_product_management`:

- `Product.createdVia`, `Product.createdBy` — provenance for admin visibility.
- `ProductImage` — permanent image URLs + Cloudinary public ids.
- `ProductStockCell` — exact colour × size stock matrix; variant and product
  totals are kept in sync so the existing cart/inventory code is unchanged.
- `TelegramSession` — one active draft per Telegram user, with expiry.
- `TelegramUpdate` — webhook/polling idempotency ledger.
- `ActivityLog` — audit trail for product, stock and unpublish actions.

## Verification

```bash
npm run typecheck
npm run lint
npm run test
npm run build
```

The service layer can also be checked end-to-end by creating a draft product,
updating one stock cell, archiving it and deleting it. Stock totals and variant
totals stay consistent with the existing inventory rules.
