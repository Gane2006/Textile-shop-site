import type { Metadata } from "next"
import Link from "next/link"
import { ContentShell } from "@/lib/content-page"

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "What Lakshimi Textiles collects, what we never see (raw body measurements), how long we keep it, and the buttons to export or erase everything in your account.",
}

export default function PrivacyPage() {
  return (
    <ContentShell title="Privacy Policy" lede="The short version: we collect what the store needs to run, your fit vector is all we ever see of your body, and you can take everything with you or erase it in one click." updated="November 2026">
      <h2>What we collect</h2>
      <ul>
        <li><strong>Account:</strong> name, email, password hash (scrypt/bcrypt-class, never reversible), phone (optional), role, marketing opt-in, consent timestamps.</li>
        <li><strong>Addresses:</strong> the ones you save for checkout.</li>
        <li><strong>Orders:</strong> line items, totals, shipping/billing snapshots, payment metadata. Raw card data is handled by Stripe — it never touches our servers.</li>
        <li><strong>Wishlist &amp; saved-for-later:</strong> product references tied to your account (or a guest cookie until you sign up).</li>
        <li><strong>Fit Passport:</strong> six normalized 0–1 numbers, your preferred ease, your consent timestamp. <strong>Never your raw measurements.</strong></li>
        <li><strong>On this device only:</strong> recently-viewed products (localStorage). We don&apos;t transmit browsing history.</li>
      </ul>

      <h2>Who processes it</h2>
      <ul>
        <li><strong>Stripe</strong> — payment processing (when card payments are enabled).</li>
        <li><strong>Resend</strong> — transactional email delivery (when enabled; otherwise messages are queued in our outbox).</li>
        <li><strong>Shippo</strong> — return labels for exchanges (only if configured).</li>
      </ul>

      <h2>Your rights and the buttons to exercise them</h2>
      <ul>
        <li><strong>Export (GDPR Art. 15/20):</strong> a machine-readable JSON of everything above, from <Link href="/account/profile">Profile &amp; Data</Link>.</li>
        <li><strong>Erasure (GDPR Art. 17):</strong> delete your account from the same page. Sessions, addresses, wishlist, saved items and your Fit Passport are erased immediately; orders are retained for accounting but irreversibly de-identified (email tombstoned, addresses scrubbed, author unlinked).</li>
        <li><strong>Fit Passport:</strong> delete it independently, any time, from <Link href="/account/fit-passport">Fit Passport</Link> — also immediate.</li>
        <li><strong>Marketing:</strong> unsubscribe toggle in Profile &amp; Data; we honor it instantly.</li>
      </ul>

      <h2>Cookies</h2>
      <p>A session cookie (httpOnly, SameSite=Lax) is set on sign-in; a guest cart/wishlist cookie is set only when you add something before signing in. No advertising or cross-site tracking cookies are set by this store.</p>

      <h2>Retention</h2>
      <p>Active account data lives as long as the account. Backups roll off on a 30-day cycle. Rate-limit and search logs are short-lived operational telemetry, not profiles.</p>

      <h2>Contact</h2>
      <p>Privacy requests: <Link href="/contact">contact us</Link> with &quot;privacy&quot; in the subject. We respond within 5 business days; export/erasure in-app is instant and doesn&apos;t require us.</p>
    </ContentShell>
  )
}
