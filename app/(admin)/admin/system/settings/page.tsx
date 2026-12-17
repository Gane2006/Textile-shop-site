import { Info, LockKeyhole, Settings2, SlidersHorizontal } from "lucide-react"

import { env } from "@/lib/env"
import { formatInr } from "@/lib/money"
import { getAdminSettings } from "@/lib/settings"
import { AdminPage } from "@/components/admin/admin-page"
import { SettingsEditorForm } from "@/components/admin/settings-editor-form"
import { StatusPill } from "@/components/admin/status-pill"

export const dynamic = "force-dynamic"

function masked(value: string | undefined): string {
  return value && value.length > 0 ? "Configured · value hidden" : "Not configured"
}

function booleanState(value: boolean): string {
  return value ? "Enabled" : "Disabled"
}

function Row({ label, value, hint, mono = false }: { label: string; value: string; hint?: string; mono?: boolean }) {
  return (
    <div className="flex flex-col gap-1 border-b border-border py-3 last:border-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
      <div>
        <dt className="text-sm font-medium">{label}</dt>
        {hint && <dd className="text-[11px] text-muted-foreground">{hint}</dd>}
      </div>
      <dd data-admin-mono={mono || undefined} className="text-sm text-foreground">
        {value}
      </dd>
    </div>
  )
}

export default async function AdminSettingsPage() {
  const settings = await getAdminSettings()
  const supportInbox = settings.supportInbox

  const commerce = [
    {
      label: "Free shipping threshold",
      value: formatInr(env.FREE_SHIPPING_THRESHOLD_CENTS),
      hint: "FREE_SHIPPING_THRESHOLD_CENTS · applied after discounts on standard shipping",
    },
    {
      label: "Standard shipping",
      value: formatInr(env.STANDARD_SHIPPING_CENTS),
      hint: "STANDARD_SHIPPING_CENTS · waived above the free-shipping threshold",
    },
    {
      label: "Express shipping",
      value: formatInr(env.EXPRESS_SHIPPING_CENTS),
      hint: "EXPRESS_SHIPPING_CENTS · never comped by the free-shipping threshold",
      mono: false,
    },
    {
      label: "Free-return window",
      value: "30 days from delivery",
      hint: "Storefront returns policy · unworn items with tags attached",
    },
    {
      label: "Support inbox",
      value: supportInbox,
      hint: "SUPPORT_INBOX · contact form destination",
    },
    {
      label: "Transactional from address",
      value: env.EMAIL_FROM,
      hint: "EMAIL_FROM · sender for outbox messages",
    },
  ]

  const integrations = [
    { label: "Environment", value: env.NODE_ENV, hint: "NODE_ENV (server-side only)" },
    { label: "Stripe payments", value: booleanState(env.stripeEnabled), hint: "Derived from STRIPE_SECRET_KEY — value hidden" },
    { label: "Stripe webhook secret", value: masked(env.STRIPE_WEBHOOK_SECRET), hint: "STRIPE_WEBHOOK_SECRET" },
    { label: "Stripe publishable key", value: masked(env.STRIPE_PUBLISHABLE_KEY), hint: "STRIPE_PUBLISHABLE_KEY" },
    { label: "Stripe tax", value: booleanState(env.STRIPE_TAX_ENABLED), hint: "STRIPE_TAX_ENABLED" },
    { label: "Resend API key", value: masked(env.RESEND_API_KEY), hint: "RESEND_API_KEY" },
    { label: "Transactional email", value: booleanState(env.emailEnabled), hint: "Derived from RESEND_API_KEY" },
    { label: "Auth secret", value: masked(env.AUTH_SECRET), hint: "AUTH_SECRET" },
    { label: "Shippo API key", value: masked(env.SHIPPO_API_KEY), hint: "SHIPPO_API_KEY" },
    { label: "Sentry DSN", value: masked(env.SENTRY_DSN), hint: "SENTRY_DSN" },
    { label: "Dev payments", value: booleanState(env.EMBER_DEV_PAYMENTS && !env.isProd), hint: "EMBER_DEV_PAYMENTS · disabled automatically in production" },
  ]

  return (
    <AdminPage
      eyebrow="System"
      title="Settings"
      description="Manage shop branding, report timezone, inventory thresholds, and inspect masked server environment status."
      actions={
        <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs text-muted-foreground">
          <LockKeyhole className="size-3.5" aria-hidden="true" />
          Secrets masked
        </span>
      }
    >
      <section className="mb-6 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-heading text-sm font-semibold">Shop &amp; Operations Settings</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Changes are saved to the database and take effect immediately across the admin console and reports.
            </p>
          </div>
          <SlidersHorizontal className="size-4 text-muted-foreground" aria-hidden="true" />
        </div>
        <SettingsEditorForm initial={settings} />
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-sm font-semibold">Commerce configuration</h2>
            <Settings2 className="size-4 text-muted-foreground" aria-hidden="true" />
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">Values read from the server environment at request time</p>
          <dl className="mt-3">
            {commerce.map((row) => (
              <Row key={row.label} label={row.label} value={row.value} hint={row.hint} mono={row.label.includes("threshold")} />
            ))}
          </dl>
        </section>

        <section className="rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-sm font-semibold">Integrations & runtime</h2>
            <LockKeyhole className="size-4 text-muted-foreground" aria-hidden="true" />
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">Only presence and state are shown — no secret material</p>
          <dl className="mt-3">
            {integrations.map((row) => (
              <Row key={row.label} label={row.label} value={row.value} hint={row.hint} />
            ))}
          </dl>
        </section>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-muted/30 p-4 text-xs text-muted-foreground">
        <Info className="size-4 shrink-0" aria-hidden="true" />
        <p className="flex-1">
          API keys and environment secrets above remain read-only for security. Update environment variables on the host and redeploy to rotate secrets.
        </p>
        <StatusPill status={env.isProd ? "active" : "pending"} label={env.isProd ? "production config" : "non-production config"} />
      </div>
    </AdminPage>
  )
}
