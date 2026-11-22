import type { Metadata } from "next"
import { ContentShell } from "@/lib/content-page"
import { ContactForm } from "./contact-form"

export const metadata: Metadata = {
  title: "Contact Us",
  description: "Questions about an order, fit, returns or privacy? We answer within 1–2 business days. Real humans, no chatbot theater.",
}

const FAQ = [
  { q: "Where is my order?", a: "Tracking is emailed the moment your order ships. You can also open Account → Orders, pick the order and see its status and tracking number." },
  { q: "It doesn't fit — now what?", a: "Account → Orders → your order → Return / Exchange. Pick “Doesn't fit”. Fit-Passport orders get a free first exchange under the Fit Guarantee." },
  { q: "Can I change my address after ordering?", a: "Usually yes within 24 hours (before the label is created). Contact support with your order number right away." },
  { q: "How do I export or delete my data?", a: "Account → Profile & Data. Export is a one-click JSON download; deletion is immediate and irreversible." },
]

export default function ContactPage() {
  return (
    <ContentShell title="Contact Us" lede="We answer within 1–2 business days. For order-specific requests, include your order number (Account → Orders) — it's the fastest way to help you.">
      <ContactForm />

      <h2>Common questions</h2>
      <div className="flex flex-col gap-3">
        {FAQ.map((item) => (
          <details key={item.q} className="rounded-lg border border-border p-4 [&_summary]:cursor-pointer">
            <summary className="text-sm font-semibold text-foreground">{item.q}</summary>
            <p className="mt-2 text-sm text-muted-foreground">{item.a}</p>
          </details>
        ))}
      </div>
    </ContentShell>
  )
}
