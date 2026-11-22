import type { Metadata } from "next"
import Link from "next/link"
import { ContentShell } from "@/lib/content-page"

export const metadata: Metadata = {
  title: "Delivery & Shipping",
  description: "Standard delivery in 3–5 business days, free over $100. Express 1–2 business days. Order processing, tracking and delivery estimates.",
}

export default function ShippingPage() {
  return (
    <ContentShell title="Delivery & Shipping" lede="Honest rates, real estimates. Everything below matches what you see at checkout." updated="November 2026">
      <h2>Rates</h2>
      <ul>
        <li><strong>Standard — 3–5 business days:</strong> $5.99, or free on orders over $100 after discounts.</li>
        <li><strong>Express — 1–2 business days:</strong> $12.99 flat. Express is never comped by free-shipping promotions.</li>
      </ul>

      <h2>Processing</h2>
      <p>Orders are picked and packed within 1 business day. You&apos;ll get an email with tracking the moment your order ships; track it any time from <Link href="/account/orders">your account</Link>. Orders placed before 2pm ET ship the same day.</p>

      <h2>Delivery estimates</h2>
      <p>Product pages show a live delivery estimate for your location before you buy (see the delivery estimate on any PDP). Estimates are calculated server-side and are not a guarantee — carriers have bad days. If something seems off, <Link href="/contact">contact us</Link> and we&apos;ll make it right.</p>

      <h2>Address problems</h2>
      <p>We can usually reroute or hold a parcel within the first 24 hours after label creation. Contact support with your order number as soon as you notice the mistake — after carrier hand-off, corrections are at the carrier&apos;s discretion.</p>

      <h2>Fit Guarantee orders</h2>
      <p>If you used the Fit Passport and a garment still doesn&apos;t fit, the exchange shipping is on us. See <Link href="/fit-guarantee">Fit Guarantee</Link>.</p>
    </ContentShell>
  )
}
