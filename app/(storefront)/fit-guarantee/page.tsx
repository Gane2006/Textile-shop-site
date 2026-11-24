import type { Metadata } from "next"
import Link from "next/link"
import { ContentShell } from "@/lib/content-page"

export const metadata: Metadata = {
  title: "Fit Guarantee",
  description: "Buy with confidence: if a Lakshimi Textiles garment sized by your Fit Passport doesn't fit, the first size exchange ships free. Eligibility, coverage and fine print.",
}

export default function FitGuaranteePage() {
  return (
    <ContentShell title="Fit Guarantee" lede="If we recommended a size and it's wrong, we make it right — free first exchange, no debate." updated="November 2026">
      <h2>What it covers</h2>
      <ul>
        <li>Garments sized using an <Link href="/account/fit-passport">active Fit Passport</Link> at checkout.</li>
        <li>The <strong>first</strong> size exchange per order, per customer, for <em>doesnt-fit</em> reasons.</li>
        <li>Both directions — up or down a size. Our fit scoring isn&apos;t infallible; fabrics and cuts vary.</li>
      </ul>

      <h2>What it doesn&apos;t cover</h2>
      <ul>
        <li>Style or color preferences, change of mind, or damaged items (standard returns policy applies, see <Link href="/returns">Returns &amp; Exchanges</Link>).</li>
        <li>Orders placed without a Fit Passport — the guarantee is anchored to the measurement vector, because that&apos;s what the recommendation was made from.</li>
        <li>Exchanges to out-of-stock sizes; we reserve stock for 14 days from approval — after that, the reservation releases.</li>
      </ul>

      <h2>How to use it</h2>
      <ol className="list-decimal pl-5 [&>li]:mt-1">
        <li>Go to <Link href="/account/orders">your orders</Link> → the order → <strong>Return / Exchange</strong>.</li>
        <li>Choose <em>Exchange</em> and reason <em>Doesn&apos;t fit</em>. The free-exchange label is applied automatically — you&apos;ll see it reflected when we approve.</li>
        <li>Pick your replacement size and ship the original back.</li>
      </ol>

      <h2>Privacy, briefly</h2>
      <p>The guarantee uses the same normalized fit vector as every recommendation — six 0–1 numbers. Raw measurements never leave your device. Delete the Fit Passport any time from <Link href="/account/fit-passport">account settings</Link>; future orders then simply aren&apos;t covered until you create a new one.</p>
    </ContentShell>
  )
}
