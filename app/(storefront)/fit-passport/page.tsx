import type { Metadata } from "next"
import Link from "next/link"
import { ContentShell } from "@/lib/content-page"
import { Button } from "@/components/ui/button"

export const metadata: Metadata = {
  title: "Fit Passport",
  description: "Six measurements, normalized on your device, stored as six 0–1 numbers. Personalized size scores on every product page. Your data, deletable any time.",
}

export default function FitPassportLandingPage() {
  return (
    <ContentShell title="Fit Passport" lede="A permanently better guess at your size — built from measurements that never leave your device as raw numbers." updated="November 2026">
      <h2>How it works</h2>
      <ol className="list-decimal pl-5 [&>li]:mt-1">
        <li><strong>You measure</strong> chest, waist, hip, inseam, shoulder and height — once, in <Link href="/account/fit-passport">your account</Link>.</li>
        <li><strong>Your browser normalizes</strong> them against our reference population into a six-number vector. The raw measurements are discarded on-device.</li>
        <li><strong>We store the vector</strong> (plus your preferred ease and consent timestamp) — nothing else.</li>
        <li><strong>Every product page</strong> scores each size against the garment&apos;s measured dimensions and shows a recommendation with a confidence band and per-size notes.</li>
      </ol>

      <h2>What it costs</h2>
      <p>Nothing. It exists to cut returns and guess-work. Confidence bands are honest: when our data is thin for a garment, we say so instead of pretending certainty.</p>

      <h2>Your data, your call</h2>
      <p>The vector is personal data, so it works like the rest of your account: export it any time from Profile &amp; Data, or delete it permanently — deletion is immediate, not a 30-day grace period. See <Link href="/privacy">Privacy Policy</Link> §Fit Passport.</p>

      <div className="flex flex-wrap gap-3 pt-2">
        <Button render={<Link href="/account/fit-passport" />}>Create your Fit Passport</Button>
        <Button variant="outline" render={<Link href="/fit-guarantee" />}>How the Fit Guarantee works</Button>
      </div>
    </ContentShell>
  )
}
