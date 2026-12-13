import type { Metadata } from "next"
import Link from "next/link"
import { ContentShell } from "@/lib/content-page"
import { formatInr } from "@/lib/money"

export const metadata: Metadata = {
  title: "Sustainability",
  description: "What Lakshimi Textiles actually does today: measured fit to cut size-guess returns, repair-friendly construction, and plain language about what we haven't fixed yet.",
}

export default function SustainabilityPage() {
  return (
    <ContentShell title="Sustainability" lede="Plain language, current as of today — including the parts that aren't fixed yet." updated="November 2026">
      <h2>Fit is our biggest lever</h2>
      <p>The most sustainable garment is the one that doesn&apos;t come back. Industry return rates for apparel hover near one in three; most are fit. Our whole fit system — <Link href="/fit-passport">Fit Passport</Link>, measured garment specs, per-size scoring — exists to drive size-related returns toward zero. Every exchange teaches the model.</p>

      <h2>Materials and construction</h2>
      <ul>
        <li>Core fabrics are selected for wash-durability over drape-at-first-glance; we&apos;d rather you keep it three years than love it three washes.</li>
        <li>Reinforced stress points (shoulder seams, pocket corners, hems) are standard, not a premium upgrade.</li>
        <li>We favor natural fibres where duty cycle allows — linen and cotton in the warm line, merino in the base layers.</li>
      </ul>

      <h2>Shipping math</h2>
      <p>Consolidating orders beats heroic packaging: free standard shipping over {formatInr(10_000)} is deliberately calibrated to encourage full-basket purchases over piecemeal re-orders. Packaging is right-sized cardboard; we don&apos;t write aspirational carbon-neutral labels we can&apos;t defend.</p>

      <h2>What we haven&apos;t fixed</h2>
      <ul>
        <li>Our logistics are not carbon-neutral yet. We measure, we offset a growing share, we don&apos;t claim victory.</li>
        <li>Traceability to mill level is partial, not universal. The goal is a published mill list; we&apos;re not there.</li>
        <li>Take-back/recycling isn&apos;t operational yet. Today the honest advice is: repair, resell, donate locally.</li>
      </ul>

      <h2>How to hold us accountable</h2>
      <p>Ask hard questions via <Link href="/contact">contact</Link>. We answer with current reality, not aspirational brochure copy.</p>
    </ContentShell>
  )
}
