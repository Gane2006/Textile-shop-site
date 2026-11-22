import type { Metadata } from "next"
import Link from "next/link"
import { ContentShell } from "@/lib/content-page"

export const metadata: Metadata = {
  title: "Returns & Exchanges",
  description: "30-day returns and size exchanges. Start a return from your account — approve, ship, refunded. Fit-related exchanges are free under the Fit Guarantee.",
}

export default function ReturnsPage() {
  return (
    <ContentShell title="Returns & Exchanges" lede="30 days from delivery, in original condition with tags attached. Start everything from your account — no forms to print unless you want them." updated="November 2026">
      <h2>How it works</h2>
      <ol className="list-decimal pl-5 [&>li]:mt-1">
        <li>Open <Link href="/account/orders">your orders</Link>, pick the order and choose <strong>Return / Exchange</strong>.</li>
        <li>Select the items and quantities. For exchanges, pick the replacement size — it must be in stock.</li>
        <li>We review and approve (usually within one business day). Exchanges reserve the replacement size for 14 days while you ship the original back.</li>
        <li>Ship it back using the RMA reference. When the parcel is scanned received, we restock and finish the outcome.</li>
      </ol>

      <h2>Exchanges (fit-related)</h2>
      <p>Doesn&apos;t fit? If the garment was bought against your <Link href="/account/fit-passport">Fit Passport</Link> or is covered by the <Link href="/fit-guarantee">Fit Guarantee</Link>, your first size exchange ships free. Exchanges replace — they never charge the difference while sizes are in stock.</p>

      <h2>Refunds</h2>
      <p>Refunds go to the original payment method. When card payments are processed via Stripe, the refund is issued automatically on completion; manual payment methods (e.g. COD) are refunded by our team within 3–5 business days and noted on the order.</p>

      <h2>What we can&apos;t take back</h2>
      <ul>
        <li>Worn, washed, or altered items.</li>
        <li>Final sale items marked <em>final sale</em> at checkout.</li>
        <li>Items reported more than 30 days after delivery.</li>
      </ul>

      <h2>Order not right?</h2>
      <p>Wrong item or damaged? Pick <strong>wrong-item</strong> or <strong>damaged</strong> in the reason dropdown — these are triaged first and we cover return shipping. Photos help; attach them in the details field.</p>
    </ContentShell>
  )
}
