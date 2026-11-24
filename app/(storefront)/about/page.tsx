import type { Metadata } from "next"
import Link from "next/link"
import { ContentShell } from "@/lib/content-page"

export const metadata: Metadata = {
  title: "Our Story",
  description: "Lakshimi Textiles makes thoroughly-measured everyday essentials — and a Fit Passport so first-time buyers in a new brand size don't have to gamble.",
}

export default function AboutPage() {
  return (
    <ContentShell title="Our Story" lede="Lakshimi Textiles is a small team obsessed with one unglamorous problem: fit." updated="November 2026">
      <h2>Why another clothing brand?</h2>
      <p>Because &quot;true to size&quot; is a slogan, not a spec. Every Lakshimi Textiles garment is measured flat — chest, length, sleeve, inseam, rise — and those measurements ship with the product data. Your <Link href="/fit-passport">Fit Passport</Link> compares your body vector against those measurements and scores every size before you buy.</p>

      <h2>What we hold ourselves to</h2>
      <ul>
        <li><strong>Measured, not modelled.</strong> Garment specs are measured off production samples, not spec-sheet fantasy.</li>
        <li><strong>Honest confidence.</strong> When our fit data is thin, we show a low-confidence band and say so.</li>
        <li><strong>Returns are a bug report.</strong> Every fit-related return feeds back into our sizing model through FitOutcomes.</li>
        <li><strong>Your data is yours.</strong> Export or erase it from your account at any time — see <Link href="/privacy">Privacy</Link>.</li>
      </ul>

      <h2>Where we&apos;re going</h2>
      <p>Better fabrics, published factory lists, and fit models that learn from every return — not just from returns people bother to explain. If you care about that, the <Link href="/sustainability">sustainability page</Link> is the honest version of where we are today.</p>
    </ContentShell>
  )
}
