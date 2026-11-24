import type { Metadata } from "next"
import Link from "next/link"
import { ContentShell } from "@/lib/content-page"

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "The agreement between you and Lakshimi Textiles: orders, pricing, fit estimates, returns, your account, and acceptable use.",
}

export default function TermsPage() {
  return (
    <ContentShell title="Terms of Service" lede="The plain-English agreement for using this store. Not legal advice; it's the contract you accept when you check out." updated="November 2026">
      <h2>Orders and payment</h2>
      <ul>
        <li>Prices are shown in USD (or your selected currency, which is display-only; settlement currency is USD). Taxes and shipping are computed at checkout.</li>
        <li>Every order starts as <em>pending</em> and is only <em>paid/confirmed</em> when the payment provider confirms it. Inventory is reserved at checkout and released if payment fails.</li>
        <li>We may cancel and refund orders that fail fraud screening or can&apos;t be fulfilled (e.g. stock miscount). Cancelled paid orders are refunded in full.</li>
      </ul>

      <h2>Fit recommendations are estimates</h2>
      <p>Fit Passport scores, confidence bands and size recommendations are statistical estimates from your measurements and our garment specs. They are not guarantees of fit. The <Link href="/fit-guarantee">Fit Guarantee</Link> — not this clause — is the remedy when a recommendation misses, and it&apos;s described there precisely.</p>

      <h2>Returns and refunds</h2>
      <p>See <Link href="/returns">Returns &amp; Exchanges</Link>. Starting a return creates a Return Merchandise Authorization (RMA); nothing moves until we approve it. Approval may be refused for out-of-policy returns with a written reason.</p>

      <h2>Your account</h2>
      <ul>
        <li>Keep your credentials secret; you&apos;re responsible for activity under your session. Sessions are invalidated on password or role change.</li>
        <li>One person per account. Don&apos;t use the store to resell stock you buy from us at checkout pricing — we may cancel such orders.</li>
        <li>We may suspend accounts that abuse discounts, RMAs, or reviews (including fake reviews — those are moderated before publication).</li>
      </ul>

      <h2>Acceptable use</h2>
      <p>No scraping that degrades service, no automated checkout hoarding, no abusive content in reviews/questions, no probing our systems beyond good-faith security research. Rate limits are enforced; repeated abuse gets blocked, not lectured.</p>

      <h2>Liability</h2>
      <p>To the maximum extent permitted by law, our aggregate liability for any claim relating to purchases is the amount you paid for the order in question. Nothing here limits rights you have under mandatory consumer law in your jurisdiction.</p>

      <h2>Changes</h2>
      <p>Material changes get a new &quot;last updated&quot; date and, for account holders, an email. Continued use after that date constitutes acceptance.</p>
    </ContentShell>
  )
}
