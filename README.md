# Next.js Ecommerce Starter (Free, Open Source)

A free, open-source Next.js ecommerce starter: a complete storefront template built with **Next.js 16**, **Tailwind CSS v4** and **shadcn/ui**. Clone it, swap in your products, and you've got a fast, accessible shop front to build your Next.js ecommerce site on.

More details and a comparison with the full kits: [thefrontkit.com/free-nextjs-ecommerce-starter](https://thefrontkit.com/free-nextjs-ecommerce-starter?utm_source=github&utm_medium=storefront-lite&utm_campaign=readme).

Made by [thefrontkit](https://thefrontkit.com?utm_source=github&utm_medium=storefront-lite&utm_campaign=readme).

## What's included

- **Home page**: hero, category grid, deals with a countdown, brand strip, trending products, customer photo grid
- **Product listing**: filters (category, brand, price, size, color, rating), sorting, grid and list views, pagination
- **Product page**: image gallery with zoom, size and color pickers, reviews, questions, "frequently bought together", recently viewed
- **Category pages and search**
- **Cart**: quantities, promo code field, save for later, order summary with shipping and tax
- **Light and dark mode**, with colors set as design tokens so a rebrand is one file
- **Accessibility built in**: skip link, keyboard navigation, visible focus states, labelled controls

Everything runs on local seed data in `data/seed.ts`, so it works the moment you install it.

## What's not included

This starter includes a working storefront, checkout, customer accounts and the Lakshimi Textiles Ops admin console backed by Prisma + SQLite. The following are deliberately out of scope:

- Discount CRUD and product-status/category-management screens (validators exist; no admin API yet)
- Email retry and outbox purge endpoints, webhook retry, and answering customer questions from the admin console (documented in the relevant System/Q&A panels)
- A production database engine: the checked-in datasource is SQLite for local development. Move to Postgres before deploying at scale.

More polished, hosted variants are available from the original kit authors:

| You need | Get |
|---|---|
| A larger storefront UI kit (56 screens, bring your own backend) | [E-commerce Kit](https://thefrontkit.com/apps/ecommerce-kit?utm_source=github&utm_medium=storefront-lite&utm_campaign=readme) · [live demo](https://ecommerce-kit-code.vercel.app) |
| Supabase (database, auth, storage) and Stripe Checkout already wired | [Full-Stack E-commerce Kit](https://thefrontkit.com/apps/ecommerce-fullstack-kit?utm_source=github&utm_medium=storefront-lite&utm_campaign=readme) · [live demo](https://ecommerce-supabase-code.vercel.app) |

## Getting started

```bash
npm install
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000).

```bash
npm run build      # production build
npm run lint       # lint
npm run typecheck  # TypeScript strict check
npm test           # Vitest unit tests
npm run test:e2e   # Playwright smoke tests (needs a running production build)
```

## Lakshimi Textiles Ops admin console

All admin pages live under `/admin` behind `requireRole("staff", "admin")`. Signed-out visitors are redirected to sign-in, and signed-in customers receive a real **HTTP 403** via Next's `forbidden()` interrupt. The Team page is admin-only and its navigation link is hidden for staff.

| Area | Routes | What it does |
|---|---|---|
| Overview | `/admin` | Paid revenue, orders, AOV and refund rate with 30-day deltas and sparklines; daily revenue chart; status funnel; action-needed queue; top sellers; recent activity. |
| Catalog | `/admin/products` | Product table with thumbnails, SKU, price, stock and demand counts; **Add product** dialog for staff/admin with server-side validation; optimistic inline stock edits (product and variants); low/out-of-stock filters. |
| Commerce | `/admin/orders`, `/admin/orders/[id]` | Server-paginated, sortable/filterable order table; CSV export; audited bulk status changes; order detail, status timeline, tracking edit and `?print=1` invoice. |
| Commerce | `/admin/returns` | RMA queue with 48-hour SLA highlight, review-note confirmations for approve/receive/complete/deny, refunds in integer cents and FitOutcome signal. |
| Engagement | `/admin/reviews`, `/admin/newsletter` | Pending-first review moderation with star distribution and spam hints; unanswered Q&A with copyable reply drafts; read-only newsletter totals and CSV export that honours unsubscribes. |
| Team (admin only) | `/admin/team` | Staff/admin list, grant by email, role changes, revoke with confirmation, self-demotion guard. Roles are never weakened by the UI: the API remains the authority. |
| System | `/admin/system/email`, `/admin/system/webhooks`, `/admin/system/settings` | Outbox queue; searchable Stripe webhook events with an escaped JSON inspector; read-only config with masked secrets. |

Demo accounts are created by `npm run db:seed` unless `SEED_DEMO_USERS=false`:

| Role | Email | Password |
|---|---|---|
| admin | `admin@ember.example` | `Admin1234!` |
| staff | `staff@ember.example` | `Staff1234!` |
| customer | `demo@ember.example` | `Demo1234!` |

Change or disable these before any non-local deployment.

Every state-changing admin request must include `X-Requested-With: ember-fetch` and a matching `Origin`; the shared `apiFetch` helper adds both automatically. Raw `fetch`/Postman calls without them are rejected with 403 by design. CSV exports live at `/api/admin/orders/export` and `/api/admin/newsletter/export` and use the same role guards.

The rebrand keeps demo email domains and internal identifiers (`ember_auth`, `ember_cart`, `ember-fetch`, `EMBER_DEV_PAYMENTS`, and the package name) unchanged so sessions, role guards and local setup keep working.

Money is stored and transported as integer minor units; `formatMoney` and `roundHalfUp` in `lib/money.ts` are the only formatting/rounding edges. Validation uses the zod schemas in `lib/validators.ts`.

## Stack

- Next.js 16 (App Router), React 19, TypeScript
- Tailwind CSS v4 with OKLCH color tokens
- shadcn/ui (Base UI primitives), lucide-react icons
- next-themes for dark mode

## Customizing

- **Products and categories:** edit `data/seed.ts`, or replace it with calls to your own API.
- **Brand colors and fonts:** edit the tokens in `app/globals.css`.
- **Store name:** the demo store is called "Lakshimi Textiles". Update `components/layout/brand-logo.tsx`, `app/layout.tsx` and `public/brand/` to change the mark, favicon or wordmark.

## Images

Product images are loaded from [Unsplash](https://unsplash.com) and are covered by the [Unsplash License](https://unsplash.com/license). Replace them with your own product photos before you launch.

## License

MIT. Use it for personal and commercial projects, including client work.
